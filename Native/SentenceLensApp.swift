import AVFoundation
import JavaScriptCore
import SwiftUI

private struct Segment: Codable, Identifiable {
    let text: String
    let role: String
    let meaning: String
    let function: String
    let kind: String
    let depth: Int
    let core: Bool
    let head: String
    let focus: Bool?

    var id: String { role + "|" + text }

    var color: Color {
        switch kind {
        case "subject": Color(red: 0.07, green: 0.36, blue: 0.72)
        case "modifier": Color(red: 0.13, green: 0.43, blue: 0.47)
        case "predicate": Color(red: 0.66, green: 0.24, blue: 0.21)
        default: Color(red: 0.52, green: 0.31, blue: 0.08)
        }
    }
}

private struct IELTSSource: Codable {
    let volume: Int
    let test: Int
    let passage: Int
    let title: String
    let url: String

    var label: String { "剑桥雅思 \(volume) · Test \(test) · Passage \(passage)" }
}

private struct Lesson: Codable, Identifiable {
    let id: String
    let title: String
    let sentence: String
    let level: Int
    let tag: String
    let translation: String
    let segments: [Segment]
    let source: IELTSSource?

    static let examples: [Lesson] = {
        guard let url = Bundle.main.url(forResource: "lessons", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let lessons = try? JSONDecoder().decode([Lesson].self, from: data) else { return [] }
        return lessons
    }()

    static let reading = examples.filter { $0.source != nil }
    static let examplesByID = Dictionary(uniqueKeysWithValues: examples.map { ($0.id, $0) })
    static let categories = ["定语从句", "名词性从句", "状语从句", "非谓语从句", "倒装与强调",
                             "虚拟语气", "比较结构", "并列与省略", "插入与同位"]

    static func analyze(_ input: String) -> Lesson? {
        guard let parserURL = Bundle.main.url(forResource: "parser", withExtension: "js"),
              let source = try? String(contentsOf: parserURL, encoding: .utf8),
              let examplesData = try? JSONEncoder().encode(examples),
              let examplesJSON = String(data: examplesData, encoding: .utf8),
              let context = JSContext(),
              let json = context.objectForKeyedSubscript("JSON"),
              let examplesValue = json.invokeMethod("parse", withArguments: [examplesJSON]) else { return nil }
        context.evaluateScript(source)
        guard let parser = context.objectForKeyedSubscript("analyzeSentence"),
              let value = parser.call(withArguments: [input, examplesValue]), !value.isNull, !value.isUndefined,
              let result = json.invokeMethod("stringify", withArguments: [value])?.toString() else { return nil }
        return try? JSONDecoder().decode(Lesson.self, from: Data(result.utf8))
    }
}

private struct StudyRecord: Codable, Identifiable {
    let lesson: Lesson
    let completedAt: Date

    var id: String { lesson.id }
    var currentLesson: Lesson { Lesson.examplesByID[id] ?? lesson }
}

private final class LessonSpeaker: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published private(set) var activeIndex: Int?
    @Published private(set) var playing = false
    private let synthesizer = AVSpeechSynthesizer()
    private var queue: [ObjectIdentifier: Int] = [:]

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    func play(_ segments: [Segment], indices: [Int]) {
        stop()
        if indices.isEmpty { return }
        playing = true
        for index in indices {
            let utterance = AVSpeechUtterance(string: segments[index].text)
            utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
            utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.85
            utterance.postUtteranceDelay = 0.25
            queue[ObjectIdentifier(utterance)] = index
            synthesizer.speak(utterance)
        }
    }

    func stop() {
        queue.removeAll()
        activeIndex = nil
        playing = false
        synthesizer.stopSpeaking(at: .immediate)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            guard let self, let index = self.queue[ObjectIdentifier(utterance)] else { return }
            self.activeIndex = index
        }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        remove(utterance)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        remove(utterance)
    }

    private func remove(_ utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            guard let self, self.queue.removeValue(forKey: ObjectIdentifier(utterance)) != nil else { return }
            if self.queue.isEmpty {
                self.activeIndex = nil
                self.playing = false
            }
        }
    }
}

@main
struct SentenceLensApp: App {
    var body: some Scene {
        WindowGroup {
            StudyView()
                .tint(Color(red: 0.04, green: 0.40, blue: 0.87))
        }
    }
}

private struct StudyView: View {
    private enum Page { case study, library, history, saved }

    @State private var page = Page.study
    @State private var lesson = Lesson.examples.first
    @State private var coreOnly = false
    @State private var showMeaning = true
    @State private var showingInput = false
    @State private var selected: Segment?
    @State private var libraryCategory = ""
    @StateObject private var speaker = LessonSpeaker()
    @AppStorage("saved-lessons-v1") private var savedData = Data()
    @AppStorage("study-records-v1") private var studyData = Data()

    private var savedLessons: [Lesson] {
        let stored = (try? JSONDecoder().decode([Lesson].self, from: savedData)) ?? []
        return stored.map { Lesson.examplesByID[$0.id] ?? $0 }
    }

    private var studyRecords: [StudyRecord] {
        (try? JSONDecoder().decode([StudyRecord].self, from: studyData)) ?? []
    }

    var body: some View {
        TabView(selection: $page) {
            NavigationStack {
                Group {
                    if let lesson { lessonView(lesson) }
                    else { ContentUnavailableView("例句加载失败", systemImage: "book") }
                }
                .navigationTitle("句读")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { showingInput = true } label: {
                            Label("拆解新句", systemImage: "plus")
                                .font(.subheadline.weight(.semibold))
                        }
                    }
                }
            }
            .tabItem { Label("拆解", systemImage: "square.3.layers.3d") }
            .tag(Page.study)

            NavigationStack { library }
                .tabItem { Label("例句库", systemImage: "book") }
                .tag(Page.library)

            NavigationStack { studyHistory }
                .tabItem { Label("学习记录", systemImage: "clock.arrow.circlepath") }
                .tag(Page.history)

            NavigationStack { collection(savedLessons, title: "收藏") }
                .tabItem { Label("收藏", systemImage: "bookmark") }
                .tag(Page.saved)
        }
        .onChange(of: page) { _, newPage in
            if newPage != .study { speaker.stop() }
        }
        .sheet(item: $selected) { segment in
            NavigationStack {
                ScrollView {
                    DetailView(segment: segment, showMeaning: showMeaning)
                        .padding(20)
                }
                .navigationTitle("意群讲解")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("完成") { selected = nil }
                    }
                }
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showingInput) {
            InputView { result in
                open(result)
                showingInput = false
            }
        }
    }

    private func lessonView(_ lesson: Lesson) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 5) {
                    Button { page = .library } label: {
                        Label(lesson.source == nil ? "长难句拆解" : "雅思例句库", systemImage: "chevron.left")
                            .font(.footnote.weight(.semibold))
                    }
                    HStack {
                        Text(lesson.title)
                            .font(.title.bold())
                            .accessibilityAddTraits(.isHeader)
                        Spacer()
                        studyButton(for: lesson)
                        let saved = savedLessons.contains(where: { $0.id == lesson.id })
                        Button { toggleSave(lesson) } label: {
                            Image(systemName: saved ? "bookmark.fill" : "bookmark")
                                .frame(minWidth: 44, minHeight: 44)
                                .background(.background, in: RoundedRectangle(cornerRadius: 10))
                        }
                        .accessibilityLabel(saved ? "取消收藏" : "收藏句子")
                    }
                }
                sentenceCard(lesson)
                structure(lesson)
                if showMeaning {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("整句释义", systemImage: "character.bubble")
                            .font(.subheadline.bold())
                            .accessibilityAddTraits(.isHeader)
                        Text(lesson.translation)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .lineSpacing(4)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background(.background, in: RoundedRectangle(cornerRadius: 15))
                }
            }
            .frame(maxWidth: 680)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .id(lesson.id)
    }

    private func studyButton(for lesson: Lesson) -> some View {
        let studied = studyRecords.contains { $0.id == lesson.id }
        return Button { toggleStudied(lesson) } label: {
            Label(studied ? "已学过" : "标记学过", systemImage: studied ? "checkmark.circle.fill" : "checkmark.circle")
                .font(.caption.weight(.semibold))
                .fixedSize(horizontal: true, vertical: false)
                .foregroundStyle(studied ? Color.green : Color.accentColor)
                .padding(.horizontal, 8)
                .frame(minWidth: 44, minHeight: 44)
                .background(studied ? Color.green.opacity(0.10) : Color(uiColor: .systemBackground),
                            in: RoundedRectangle(cornerRadius: 10))
        }
        .accessibilityLabel(studied ? "取消学过标记" : "标记学过")
    }

    private var studyHistory: some View {
        let records = studyRecords
        return Group {
            if records.isEmpty {
                ContentUnavailableView("还没有学习记录", systemImage: "clock.arrow.circlepath",
                                       description: Text("在拆解页标记学过，之后就能在这里回看。"))
            } else {
                List {
                    Section {
                        ForEach(records) { record in
                            lessonRow(record.currentLesson, completedAt: record.completedAt)
                        }
                    } header: {
                        Text("已学 \(records.count) 句")
                    }
                }
            }
        }
        .navigationTitle("学习记录")
    }

    private func sentenceCard(_ lesson: Lesson) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(highlightedSentence(lesson))
                .font(.system(.title2, design: .serif))
                .lineSpacing(4)
                .fixedSize(horizontal: false, vertical: true)
            Divider()
            ViewThatFits(in: .horizontal) {
                HStack {
                    DifficultyView(level: lesson.level, tag: lesson.tag)
                    Spacer(minLength: 8)
                    speechButton(lesson)
                }
                VStack(alignment: .leading, spacing: 8) {
                    DifficultyView(level: lesson.level, tag: lesson.tag)
                    speechButton(lesson)
                }
            }
            if let source = lesson.source, let url = URL(string: source.url) {
                Divider()
                Link(destination: url) {
                    VStack(alignment: .leading, spacing: 4) {
                        Label(source.label, systemImage: "arrow.up.right")
                            .font(.caption.weight(.semibold))
                        Text(source.title).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .accessibilityHint("打开阅读原文")
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.blue.opacity(0.08), in: RoundedRectangle(cornerRadius: 17))
    }

    private func speechButton(_ lesson: Lesson) -> some View {
        Button {
            if speaker.playing { speaker.stop() }
            else {
                speaker.play(lesson.segments, indices: lesson.segments.indices.filter {
                    !coreOnly || lesson.segments[$0].core
                })
            }
        } label: {
            Label(speaker.playing ? "停止朗读" : "按意群朗读",
                  systemImage: speaker.playing ? "stop.fill" : "speaker.wave.2")
                .font(.footnote.weight(.semibold))
                .padding(.horizontal, 8)
                .frame(minHeight: 36)
                .background(.background, in: RoundedRectangle(cornerRadius: 8))
        }
    }

    private func highlightedSentence(_ lesson: Lesson) -> AttributedString {
        guard let activeIndex = speaker.activeIndex else { return AttributedString(lesson.sentence) }
        var cursor = lesson.sentence.startIndex
        for index in 0...activeIndex {
            guard let range = lesson.sentence.range(of: lesson.segments[index].text,
                                                     range: cursor..<lesson.sentence.endIndex) else { break }
            if index == activeIndex {
                var result = AttributedString(String(lesson.sentence[..<range.lowerBound]))
                var emphasis = AttributedString(String(lesson.sentence[range]))
                emphasis.backgroundColor = Color.blue.opacity(0.22)
                result += emphasis
                result += AttributedString(String(lesson.sentence[range.upperBound...]))
                return result
            }
            cursor = range.upperBound
        }
        return AttributedString(lesson.sentence)
    }

    private func structure(_ lesson: Lesson) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 9) {
                Picker("拆解视图", selection: $coreOnly) {
                    Text("完整拆解").tag(false)
                    Text("只看主干").tag(true)
                }
                .pickerStyle(.segmented)
                .onChange(of: coreOnly) { _, _ in speaker.stop() }

                Button { showMeaning.toggle() } label: {
                    Image(systemName: showMeaning ? "eye" : "eye.slash")
                        .font(.body.weight(.semibold))
                        .frame(minWidth: 44, minHeight: 36)
                        .background(.blue.opacity(0.08), in: RoundedRectangle(cornerRadius: 9))
                }
                .accessibilityLabel(showMeaning ? "隐藏中文释义" : "显示中文释义")
            }
            Text("点击意群查看讲解 · 眼睛按钮切换释义")
                .font(.caption)
                .foregroundStyle(.secondary)
            ForEach(lesson.segments.indices.filter { !coreOnly || lesson.segments[$0].core }, id: \.self) { index in
                let segment = lesson.segments[index]
                Button { selected = segment } label: {
                    SegmentRow(segment: segment, showMeaning: showMeaning, playing: speaker.activeIndex == index)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(10)
        .background(.background, in: RoundedRectangle(cornerRadius: 15))
    }

    private var library: some View {
        let lessons = Lesson.reading.filter { libraryCategory.isEmpty || $0.tag == libraryCategory }
        return List {
            Section {
                Picker("语法分类", selection: $libraryCategory) {
                    Text("全部 · \(Lesson.reading.count) 句").tag("")
                    ForEach(Lesson.categories, id: \.self) { category in
                        let count = Lesson.reading.filter { $0.tag == category }.count
                        Text("\(category) · \(count) 句").tag(category)
                    }
                }
            } footer: {
                Text("\(Lesson.reading.count) 句剑桥雅思学术类阅读原句 · \(Lesson.categories.count) 类语法结构")
            }
            Section {
                ForEach(lessons) { lessonRow($0) }
            } header: {
                Text("\(libraryCategory.isEmpty ? "全部例句" : libraryCategory) · \(lessons.count) 句")
            }
        }
        .navigationTitle("雅思阅读例句库")
    }

    private func lessonRow(_ item: Lesson, completedAt: Date? = nil) -> some View {
        Button { open(item) } label: {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    DifficultyView(level: item.level, tag: item.tag)
                    if let completedAt {
                        Spacer(minLength: 8)
                        Text(completedAt.formatted(date: .abbreviated, time: .shortened))
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                Text(item.title).font(.headline)
                Text(item.sentence)
                    .font(.system(.body, design: .serif))
                    .lineLimit(4)
                if let source = item.source {
                    Text(source.label).font(.caption).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 5)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func collection(_ lessons: [Lesson], title: String) -> some View {
        Group {
            if lessons.isEmpty {
                ContentUnavailableView("还没有收藏的句子", systemImage: "bookmark",
                                       description: Text("点击句子标题旁的书签，即可在这里复习。"))
            } else {
                List(lessons) { lessonRow($0) }
            }
        }
        .navigationTitle(title)
    }

    private func open(_ result: Lesson) {
        speaker.stop()
        lesson = result
        coreOnly = false
        page = .study
    }

    private func toggleSave(_ lesson: Lesson) {
        var items = savedLessons
        if let index = items.firstIndex(where: { $0.id == lesson.id }) {
            items.remove(at: index)
        } else {
            items.append(lesson)
        }
        if let data = try? JSONEncoder().encode(items) {
            savedData = data
        }
    }

    private func toggleStudied(_ lesson: Lesson) {
        var records = studyRecords
        if let index = records.firstIndex(where: { $0.id == lesson.id }) {
            records.remove(at: index)
        } else {
            records.insert(StudyRecord(lesson: lesson, completedAt: Date()), at: 0)
        }
        if let data = try? JSONEncoder().encode(records) {
            studyData = data
        }
    }
}

private struct SegmentPill: View {
    let segment: Segment

    var body: some View {
        HStack(spacing: 4) {
            Text(segment.role)
                .font(.caption.weight(.semibold))
                .foregroundStyle(segment.color)
                .padding(.horizontal, 6)
                .padding(.vertical, 3)
                .background(segment.color.opacity(0.11), in: RoundedRectangle(cornerRadius: 6))
            if segment.focus == true {
                Text("重点")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.tint)
            }
        }
    }
}

private struct SegmentRow: View {
    let segment: Segment
    let showMeaning: Bool
    let playing: Bool

    var body: some View {
        HStack(spacing: 7) {
            HStack(spacing: 6) {
                ForEach(0..<segment.depth, id: \.self) { _ in
                    Capsule().fill(Color.secondary.opacity(0.17)).frame(width: 2)
                }
                Capsule().fill(segment.color.opacity(0.72)).frame(width: 3)
            }
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 5) {
                Text(segment.text)
                    .font(.system(.title3, design: .serif, weight: segment.core ? .bold : .regular))
                if showMeaning {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 6) {
                            SegmentPill(segment: segment)
                            meaning
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            SegmentPill(segment: segment)
                            meaning
                        }
                    }
                } else {
                    SegmentPill(segment: segment)
                }
            }
            Spacer(minLength: 2)
            Image(systemName: "chevron.right")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.tertiary)
                .accessibilityHidden(true)
        }
        .padding(7)
        .frame(minHeight: 50)
        .fixedSize(horizontal: false, vertical: true)
        .background(playing ? Color.blue.opacity(0.11) : Color.clear, in: RoundedRectangle(cornerRadius: 8))
        .contentShape(Rectangle())
    }

    private var meaning: some View {
        Text(segment.meaning).font(.caption).foregroundStyle(.secondary)
    }
}

private struct DifficultyView: View {
    let level: Int
    let tag: String

    var body: some View {
        HStack(spacing: 8) {
            if level > 0 {
                HStack(spacing: 2) {
                    ForEach(0..<5) { index in
                        Image(systemName: index < level ? "star.fill" : "star")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(index < level ? Color.orange : Color.secondary)
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("难度 \(level) 级，共 5 级")
            }
            Text(tag)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary)
                .padding(.horizontal, 7)
                .padding(.vertical, 4)
                .background(Color.secondary.opacity(0.11), in: RoundedRectangle(cornerRadius: 6))
        }
        .fixedSize(horizontal: true, vertical: false)
    }
}

private struct DetailView: View {
    let segment: Segment
    let showMeaning: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SegmentPill(segment: segment)
            Text(segment.text)
                .font(.system(.title, design: .serif, weight: .bold))
            if showMeaning {
                Text(segment.meaning).foregroundStyle(.secondary)
            }
            Divider()
            Text("语法功能").font(.headline).accessibilityAddTraits(.isHeader)
            Text(segment.function).foregroundStyle(.secondary).lineSpacing(4)
            if !segment.head.isEmpty {
                HStack {
                    Text(segment.role.contains("定语") || segment.role.contains("修饰") ? "修饰对象" : "关联成分")
                        .font(.footnote)
                    Spacer()
                    Text(segment.head)
                        .font(.system(.subheadline, design: .serif, weight: .semibold))
                }
                .padding(10)
                .background(.blue.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct InputView: View {
    let onAnalyze: (Lesson) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("例如：She reads books in the library.", text: $input, axis: .vertical)
                        .lineLimit(3...6)
                        .keyboardType(.asciiCapable)
                        .textInputAutocapitalization(.sentences)
                        .onChange(of: input) { _, _ in error = nil }
                } header: {
                    Text("输入一个英文陈述句")
                } footer: {
                    Text("本地规则支持部分常见简单句。复杂从句可在例句库练习。")
                }
                if let error {
                    Text(error).foregroundStyle(.red)
                }
                Button("填入示例") { input = "She reads books in the library." }
                Button("开始拆解") {
                    if let result = Lesson.analyze(input) {
                        onAnalyze(result)
                    } else {
                        error = input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                            ? "请输入要拆解的英文句子。"
                            : "暂时无法可靠识别这句话。可以试试带主语、动词和宾语的常见陈述句。"
                    }
                }
                .fontWeight(.semibold)
            }
            .navigationTitle("拆解新句")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
            }
        }
    }
}
