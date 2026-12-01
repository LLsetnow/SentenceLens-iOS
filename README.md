# 句读

一款用中文讲解英语句子结构的 SwiftUI 应用。

在线预览（支持 iPhone Safari「添加到主屏幕」）：https://llsetnow.github.io/SentenceLens-iOS/

## 页面截图

### 句子拆解与意群讲解

![句子拆解与意群讲解](docs/screenshots/desktop-analysis.png)

### 雅思阅读例句库

![雅思阅读例句库](docs/screenshots/desktop-library.png)

### 移动端视图（iPhone）

<img src="docs/screenshots/mobile-analysis.png" alt="移动端句子拆解" width="320" />

## 在 iPhone 模拟器运行

1. 在 macOS 上解压项目，用 Xcode 16 或更新版本打开 `SentenceLens.xcodeproj`。
2. 选择 `SentenceLens` 方案和一台搭载 iOS 17 或更新版本的 iPhone 模拟器。
3. 按 ⌘R 运行。若安装到 iPhone，在 Xcode 的 Signing & Capabilities 里选择自己的开发团队和唯一的 Bundle ID。

## 学习方式

- 点击任一意群，查看中文短译、语法功能和它关联的成分。彩色竖线区分句法角色，缩进表示修饰层次。
- 「只看主干」保留主语、谓语及必需的宾语或表语。眼睛按钮可隐藏短译和整句释义。
- 「按意群朗读」使用系统英语语音逐段朗读，也适用于主干视图。收藏保存在当前设备。
- 在书签左侧点「标记学过」，即可在「学习记录」查看已学句子和标记时间。再次点击可取消标记。学习记录保存在当前设备或浏览器。
- 雅思阅读例句库收录 100 句剑桥雅思学术类阅读原句。可按九类语法结构筛选。完整拆解按原句顺序显示主干、从句内部成分和多层修饰语，每个意群均有独立释义和功能讲解。每句按一个主要学习重点归类，并附原文出处。
- 首屏保留参考图中的演示长句。自定义拆解在设备上使用有限词表和句型规则，适用于部分简单陈述句。可试用 `She reads books in the library.` 或 `The young student studies English every day.`。

## 浏览器预览

`Preview` 与 iOS 项目共用例句和规则。进入该目录，运行 `python3 -m http.server 3000`，访问 `http://localhost:3000`。浏览器朗读取决于设备提供的语音。
