const icons = {
  brand:'<path d="M6 5v14M11 6h7m-7 6h5m-5 6h7"/><circle cx="6" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="6" cy="18" r="1.5" fill="currentColor" stroke="none"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  back:'<path d="m14 6-6 6 6 6"/>', chevron:'<path d="m9 6 6 6-6 6"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  bookmark:'<path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4z"/>',
  history:'<path d="M3 5v5h5M3.6 10A8.5 8.5 0 1 1 4 16m8-8v4l3 2"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.4 2.4 4.6-4.6"/>',
  audio:'<path d="M11 5 6 9H3v6h3l5 4zm4 4a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  eye:'<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.7"/>',
  eyeoff:'<path d="m3 3 18 18M9.6 5.8c.8-.2 1.6-.3 2.4-.3 6.4 0 10 6.5 10 6.5a14 14 0 0 1-2.4 2.9M6 7a15 15 0 0 0-4 5s3.6 6.5 10 6.5c1.3 0 2.5-.3 3.5-.7"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  book:'<path d="M12 6c-3-2.5-6-2.5-9-2v15c3-.5 6-.5 9 2 3-2.5 6-2.5 9-2V4c-3-.5-6-.5-9 2v15"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  diagram:'<rect x="2.5" y="4" width="6" height="5" rx="1"/><rect x="15.5" y="15" width="6" height="5" rx="1"/><path d="M5.5 9v6.5a2 2 0 0 0 2 2h8"/>',
  translate:'<path d="M3 5h12M9 3v2m4 0c0 6-4 10-9 12m2-9c1 3 3 5 6 7m1 5 4-10 4 10m-7-3h6"/>',
  star:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const app = document.querySelector("#app");
const inputDialog = document.querySelector("#input-dialog");
const detailDialog = document.querySelector("#detail-dialog");
const compact = matchMedia("(max-width: 760px)");
let examples = [];
let lesson;
let selected = 0;
let coreOnly = false;
let showMeaning = true;
let playing = false;
let spoken = -1;
let speechGeneration = 0;
let toastTimer;
let view = "analysis";
let category = "";
let saved = [];
const studyKey = "judu-studied-v1";
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {dateStyle:"medium", timeStyle:"short"});
let studyRecords = readStudyRecords() ?? [];
try {
  const stored = JSON.parse(localStorage.getItem("judu-saved-v1") || "[]");
  if (Array.isArray(stored)) saved = stored;
} catch {}

function readStudyRecords() {
  try {
    const records = JSON.parse(localStorage.getItem(studyKey) || "[]");
    if (!Array.isArray(records)) return [];
    return records.filter(record => typeof record?.lesson?.id === "string" &&
      typeof record.completedAt === "string" && Number.isFinite(Date.parse(record.completedAt)));
  } catch {
    return null;
  }
}

document.querySelectorAll("[data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon); });
const isSaved = () => saved.some(item => item.id === lesson.id);
const isStudied = () => studyRecords.some(record => record.lesson.id === lesson.id);
const sourceLabel = source => `剑桥雅思 ${source.volume} · Test ${source.test} · Passage ${source.passage}`;
const readingLessons = () => examples.filter(item => item.source);
function libraryLessons() {
  if (view === "saved") return saved;
  if (view === "history") return studyRecords.map(({lesson: recorded}) => examples.find(item => item.id === recorded.id) ?? recorded);
  return readingLessons().filter(item => !category || item.tag === category);
}
const stars = level => level ? '<span class="stars" aria-label="难度 ' + level + ' 级，共 5 级">' +
  Array.from({length:5}, (_, i) => '<span class="' + (i < level ? 'star-filled' : '') + '">' + icon("star") + '</span>').join("") + '</span>' : "";

function detail(segment, mobile) {
  return `<section class="detail-card ${mobile ? 'detail-mobile' : ''}">
    <div class="panel-heading"><span class="panel-icon">${icon("diagram")}</span><h2 ${mobile ? 'id="mobile-detail-title"' : ''}>意群讲解</h2>
    ${mobile ? '<button class="icon-button" data-action="close-detail" aria-label="关闭">' + icon("x") + '</button>' : ''}
    </div>
    <div class="detail-content">
      <span class="pill ${segment.kind}">${escapeHTML(segment.role)}</span>
      <h3 lang="en">${escapeHTML(segment.text)}</h3>
      ${showMeaning ? '<p class="detail-meaning">' + escapeHTML(segment.meaning) + '</p>' : ''}
      <div class="function"><h4>语法功能</h4><p>${escapeHTML(segment.function)}</p></div>
      ${segment.head ? `<div class="relation"><span>${/定语|修饰/.test(segment.role) ? "修饰对象" : "关联成分"}</span><strong lang="en">${escapeHTML(segment.head)}</strong></div>` : ""}
    </div>
  </section>`;
}

function sentenceParts() {
  let remaining = lesson.sentence;
  return lesson.segments.map((segment, index) => {
    const start = remaining.indexOf(segment.text);
    if (start === -1) return escapeHTML(remaining);
    const before = remaining.slice(0, start);
    remaining = remaining.slice(start + segment.text.length);
    const after = index === lesson.segments.length - 1 ? escapeHTML(remaining) : "";
    return escapeHTML(before) + '<span class="sentence-part' + (index === spoken ? ' speaking' : '') +
      '" data-sentence-part="' + index + '">' + escapeHTML(segment.text) + '</span>' + after;
  }).join("");
}

function renderAnalysis() {
  const rows = lesson.segments.map((segment, index) => {
    if (coreOnly && !segment.core) return "";
    return `<button class="segment ${segment.kind} ${index === selected ? 'selected' : ''} ${index === spoken ? 'playing' : ''}" data-segment="${index}" aria-pressed="${index === selected}" style="--depth:${segment.depth}">
      <span class="segment-indent">${'<i></i>'.repeat(segment.depth)}<i class="accent"></i></span>
      <span class="segment-content"><span class="segment-text" lang="en">${escapeHTML(segment.text)}</span><span class="segment-meta"><span class="pill ${segment.kind}">${escapeHTML(segment.role)}</span>${segment.focus ? '<span class="focus-label">重点</span>' : ''}${showMeaning ? '<span class="meaning">' + escapeHTML(segment.meaning) + '</span>' : ''}</span></span>
      <span class="row-chevron">${icon("chevron")}</span>
    </button>`;
  }).join("");
  app.innerHTML = `<div class="lesson-heading">
    <button class="back-link" data-view="library">${icon("back")}<span>${lesson.source ? "雅思例句库" : "长难句拆解"}</span></button>
    <div class="title-line"><h1>${escapeHTML(lesson.title)}</h1><div class="lesson-actions">
      <button class="study-button" aria-label="学过" aria-pressed="${isStudied()}" data-action="study">${icon("check")}<span>${isStudied() ? "已学过" : "标记学过"}</span></button>
      <button class="icon-button save-button ${isSaved() ? 'is-saved' : ''}" aria-label="收藏句子" aria-pressed="${isSaved()}" data-action="save">${icon("bookmark")}</button>
    </div></div>
  </div>
  <div class="lesson-layout">
    <div class="main-column">
      <section class="sentence-card" aria-label="英文原句">
        <p class="original" lang="en">${sentenceParts()}</p>
        <div class="sentence-bottom"><div class="sentence-meta">${stars(lesson.level)}<span class="tag">${escapeHTML(lesson.tag)}</span></div>
          <button class="audio-button" data-action="speech" aria-pressed="${playing}">${icon(playing ? "stop" : "audio")}${playing ? "停止朗读" : "按意群朗读"}</button>
        </div>
        ${lesson.source ? `<div class="sentence-source"><a href="${escapeHTML(lesson.source.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(sourceLabel(lesson.source))}${icon("arrow")}</a><span lang="en">${escapeHTML(lesson.source.title)}</span></div>` : ""}
      </section>
      <section class="structure" aria-label="句子结构">
        <div class="structure-toolbar">
          <div class="segmented" role="group" aria-label="拆解视图">
            <button data-action="full" aria-pressed="${!coreOnly}">完整拆解</button>
            <button data-action="core" aria-pressed="${coreOnly}">只看主干</button>
          </div>
          <button class="icon-button visibility" data-action="meaning" aria-label="显示中文释义" aria-pressed="${showMeaning}">${icon(showMeaning ? "eye" : "eyeoff")}</button>
        </div>
        <p class="structure-hint">${icon("info")}点击意群查看讲解 · 眼睛按钮切换释义</p>
        <div class="segments">${rows}</div>
      </section>
    </div>
    <aside class="side-column" aria-label="讲解与释义">
      ${detail(lesson.segments[selected], false)}
      ${showMeaning ? '<section class="translation-card"><div class="panel-heading"><span class="panel-icon">' + icon("translate") + '</span><h2>整句释义</h2></div><p>' + escapeHTML(lesson.translation) + '</p></section>' : ''}
    </aside>
  </div>
  ${showMeaning ? '<section class="mobile-translation translation-card"><div class="panel-heading"><span class="panel-icon">' + icon("translate") + '</span><h2>整句释义</h2></div><p>' + escapeHTML(lesson.translation) + '</p></section>' : ''}`;
}

function renderLibrary() {
  const browsing = view === "library";
  const reviewing = view === "history";
  const collection = libraryLessons();
  const reading = readingLessons();
  const counts = new Map();
  reading.forEach(item => counts.set(item.tag, (counts.get(item.tag) || 0) + 1));
  const choices = [["", reading.length], ...counts.entries()];
  const heading = browsing ? "雅思阅读例句库" : reviewing ? "学习记录" : "收藏";
  const summary = browsing ? `${reading.length} 句剑桥雅思学术类阅读原句 · ${counts.size} 类语法结构`
    : reviewing ? `已学 ${collection.length} 句` : "随时回顾已收藏的句子。";
  app.innerHTML = `<div class="library-heading"><h1>${heading}</h1><p>${summary}</p></div>
    ${browsing ? `<div class="category-filters" role="group" aria-label="语法分类">${choices.map(([name, count], index) =>
      `<button class="category-filter" data-category="${index}" aria-pressed="${category === name}">${escapeHTML(name || "全部")} <span>${count}</span></button>`
    ).join("")}</div>
    <div class="library-results"><h2>${escapeHTML(category || "全部例句")}</h2><span>${collection.length} 句</span></div>` : ""}
    <div class="library-grid">
    ${collection.map((item, index) => {
      const completed = reviewing ? studyRecords[index].completedAt : null;
      return `<button class="library-card" data-lesson="${index}"><span class="library-top"><span class="tag">${escapeHTML(item.tag)}</span>${completed ? `<time class="study-date" datetime="${escapeHTML(completed)}">${dateFormatter.format(new Date(completed))}</time>` : stars(item.level)}</span><strong>${escapeHTML(item.title)}</strong><p lang="en">${escapeHTML(item.sentence)}</p><span class="library-card-footer">${item.source ? `<span class="library-source">${escapeHTML(sourceLabel(item.source))}</span>` : ""}<span class="open-lesson">查看拆解${icon("arrow")}</span></span></button>`;
    }).join("")}
    ${collection.length ? "" : `<div class="empty-card">${icon(reviewing ? "history" : "bookmark")}
      <h2>${reviewing ? "还没有学习记录" : "还没有收藏的句子"}</h2>
      <p>${reviewing ? "在拆解页标记学过，之后就能在这里回看。" : "点击句子标题旁的书签，即可在这里复习。"}</p>
      <button class="secondary" data-view="library">浏览例句</button></div>`}</div>`;
}

function render(focusSelector) {
  document.querySelectorAll("nav [data-view]").forEach(button => {
    if (button.dataset.view === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (view === "analysis") renderAnalysis();
  else renderLibrary();
  if (focusSelector) app.querySelector(focusSelector)?.focus({preventScroll:true});
}
function navigate(next) {
  if (view === next) return;
  stopSpeech();
  view = next;
  history.replaceState(null, "", "#" + view);
  render();
  window.scrollTo(0, 0);
}
function openLesson(next) {
  stopSpeech();
  lesson = next;
  const focal = lesson.segments.findIndex(segment => segment.focus);
  selected = focal >= 0 ? focal : Math.max(0, lesson.segments.findIndex(segment => segment.core));
  coreOnly = false;
  view = "analysis";
  if (location.hash) history.replaceState(null, "", "#analysis");
  render();
  window.scrollTo(0, 0);
}
function notify(message) {
  const status = document.querySelector("#status");
  status.hidden = false;
  status.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { status.hidden = true; }, 2100);
}
function updateSpeech() {
  const audio = app.querySelector(".audio-button");
  if (!audio) return;
  audio.innerHTML = icon(playing ? "stop" : "audio") + (playing ? "停止朗读" : "按意群朗读");
  audio.setAttribute("aria-pressed", String(playing));
  app.querySelectorAll("[data-sentence-part]").forEach(node => node.classList.toggle("speaking", +node.dataset.sentencePart === spoken));
  app.querySelectorAll("[data-segment]").forEach(node => node.classList.toggle("playing", +node.dataset.segment === spoken));
}
function stopSpeech() {
  if (!playing) return;
  speechGeneration++;
  playing = false;
  spoken = -1;
  window.speechSynthesis.cancel();
  updateSpeech();
}
function startSpeech() {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return notify("当前浏览器无法朗读。");
  const indices = lesson.segments.map((_, i) => i).filter(i => !coreOnly || lesson.segments[i].core);
  const generation = ++speechGeneration;
  playing = true;
  const takeTurn = position => {
    if (speechGeneration !== generation) return;
    if (position >= indices.length) {
      playing = false;
      spoken = -1;
      updateSpeech();
      return;
    }
    spoken = indices[position];
    updateSpeech();
    const utterance = new SpeechSynthesisUtterance(lesson.segments[spoken].text);
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    utterance.onend = () => setTimeout(() => takeTurn(position + 1), 250);
    utterance.onerror = () => {
      if (generation !== speechGeneration) return;
      stopSpeech();
      notify("朗读暂不可用，请检查设备的英语语音。");
    };
    window.speechSynthesis.speak(utterance);
  };
  takeTurn(0);
}

document.addEventListener("click", event => {
  const target = event.target.closest("[data-view], [data-action], [data-segment], [data-lesson], [data-category]");
  if (!target || !lesson) return;
  if (target.dataset.view) {
    event.preventDefault();
    navigate(target.dataset.view);
    return;
  }
  if (target.dataset.lesson !== undefined) {
    openLesson(libraryLessons()[+target.dataset.lesson]);
    return;
  }
  if (target.dataset.category !== undefined) {
    const categories = ["", ...new Set(readingLessons().map(item => item.tag))];
    category = categories[+target.dataset.category];
    render('[data-category="' + target.dataset.category + '"]');
    return;
  }
  if (target.dataset.segment !== undefined) {
    selected = +target.dataset.segment;
    render('[data-segment="' + selected + '"]');
    if (compact.matches) {
      document.querySelector("#mobile-detail").innerHTML = detail(lesson.segments[selected], true);
      detailDialog.showModal();
    }
    return;
  }
  switch (target.dataset.action) {
    case "full":
    case "core":
      stopSpeech();
      coreOnly = target.dataset.action === "core";
      if (coreOnly && !lesson.segments[selected].core) selected = lesson.segments.findIndex(segment => segment.core);
      render('[data-action="' + target.dataset.action + '"]');
      break;
    case "meaning":
      showMeaning = !showMeaning;
      render('[data-action="meaning"]');
      break;
    case "save": {
      const removing = isSaved();
      saved = removing ? saved.filter(item => item.id !== lesson.id) : [...saved, lesson];
      try { localStorage.setItem("judu-saved-v1", JSON.stringify(saved)); } catch {}
      render('[data-action="save"]');
      notify(removing ? "已取消收藏" : "已收藏句子");
      break;
    }
    case "study": {
      const current = readStudyRecords();
      if (!current) {
        notify("无法读取学习记录，请检查浏览器存储设置。");
        break;
      }
      const marked = current.some(record => record.lesson.id === lesson.id);
      const next = marked ? current.filter(record => record.lesson.id !== lesson.id)
        : [{lesson, completedAt: new Date().toISOString()}, ...current];
      try {
        localStorage.setItem(studyKey, JSON.stringify(next));
      } catch {
        notify("无法保存学习记录，请检查浏览器存储设置。");
        break;
      }
      studyRecords = next;
      render('[data-action="study"]');
      notify(marked ? "已取消学过标记" : "已加入学习记录");
      break;
    }
    case "speech":
      if (playing) stopSpeech();
      else startSpeech();
      break;
    case "input":
      inputDialog.showModal();
      break;
    case "close-input":
      inputDialog.close();
      break;
    case "close-detail":
      detailDialog.close();
      break;
    case "try-example":
      document.querySelector("#sentence-input").value = "She reads books in the library.";
      document.querySelector("#input-error").hidden = true;
      document.querySelector("#sentence-input").focus();
      break;
  }
});
compact.addEventListener("change", () => { if (!compact.matches) detailDialog.close(); });
window.addEventListener("storage", event => {
  if (event.key !== studyKey && event.key !== null) return;
  studyRecords = readStudyRecords() ?? studyRecords;
  if (lesson && (view === "analysis" || view === "history")) render();
});
document.querySelector("#sentence-input").addEventListener("input", () => { document.querySelector("#input-error").hidden = true; });
document.querySelector("#input-form").addEventListener("submit", event => {
  event.preventDefault();
  const field = document.querySelector("#sentence-input");
  const error = document.querySelector("#input-error");
  const result = analyzeSentence(field.value, examples);
  if (!result) {
    error.textContent = field.value.trim() ? "暂时无法可靠识别这句话。可以试试带主语、动词和宾语的常见陈述句。" : "请输入要拆解的英文句子。";
    error.hidden = false;
    return;
  }
  inputDialog.close();
  field.value = "";
  error.hidden = true;
  openLesson(result);
});

fetch("lessons.json").then(response => {
  if (!response.ok) throw new Error("Unable to load lessons");
  return response.json();
}).then(data => {
  const initialView = location.hash.slice(1);
  examples = data;
  const currentLessons = new Map(examples.map(item => [item.id, item]));
  saved = saved.map(item => currentLessons.get(item.id) ?? item);
  app.removeAttribute("aria-busy");
  openLesson(examples[0]);
  if (["library", "saved", "history"].includes(initialView)) navigate(initialView);
}).catch(() => {
  app.removeAttribute("aria-busy");
  app.textContent = "例句加载失败，请刷新页面。";
});
