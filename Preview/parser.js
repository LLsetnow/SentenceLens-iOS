/* Shared by the browser preview and JavaScriptCore in the iOS app. */
function analyzeSentence(input, examples) {
  const cleaned = input.trim().replace(/\s+/g, " ");
  const normalized = text => text.toLowerCase().replace(/[.!?]$/, "");
  const example = examples.find(lesson => normalized(lesson.sentence) === normalized(cleaned));
  if (example) return example;

  const words = cleaned.replace(/\.$/, "").split(" ");
  if (!cleaned || cleaned.length > 220 || words.length < 2 ||
      !/^[A-Za-z][A-Za-z' -]*\.?$/.test(cleaned)) return null;

  const verbs = {
    am:"是／处于", is:"是／处于", are:"是／处于", was:"曾是／处于", were:"曾是／处于",
    read:"阅读", reads:"阅读", wrote:"写了", write:"写", writes:"写",
    like:"喜欢", likes:"喜欢", liked:"喜欢", love:"喜爱", loves:"喜爱", loved:"喜爱",
    play:"玩／演奏", plays:"玩／演奏", played:"玩了／演奏了",
    study:"学习", studies:"学习", studied:"学了", learn:"学习", learns:"学习", learned:"学了",
    watch:"观看", watches:"观看", watched:"观看了", saw:"看见了", sees:"看见", see:"看见",
    eat:"吃", eats:"吃", ate:"吃了", drink:"喝", drinks:"喝", drank:"喝了",
    walk:"步行", walks:"步行", walked:"步行了", run:"跑", runs:"跑", ran:"跑了",
    went:"去了", go:"去", goes:"去", work:"工作", works:"工作", worked:"工作过",
    sleep:"睡觉", sleeps:"睡觉", slept:"睡了", arrived:"到了", arrive:"到达", arrives:"到达",
    opened:"开了", opens:"开", open:"开", enjoy:"喜欢", enjoys:"喜欢", enjoyed:"喜欢",
    have:"有", has:"有", had:"有过"
  };
  const nouns = {
    i:"我", you:"你", he:"他", she:"她", it:"它", we:"我们", they:"他们",
    cat:"猫", cats:"猫", dog:"狗", dogs:"狗", student:"学生", students:"学生",
    teacher:"老师", teachers:"老师", boy:"男孩", girl:"女孩", friend:"朋友", friends:"朋友",
    book:"书", books:"书", apple:"苹果", apples:"苹果", music:"音乐", piano:"钢琴",
    english:"英语", football:"足球", tennis:"网球", movie:"电影", movies:"电影",
    school:"学校", library:"图书馆", park:"公园", room:"房间", class:"课堂", home:"家",
    water:"水", tea:"茶", coffee:"咖啡", dinner:"晚餐", bed:"床", door:"门",
    morning:"早上", afternoon:"下午", evening:"晚上", monday:"周一", tuesday:"周二"
  };
  const adjectives = {
    young:"年轻", new:"新", old:"老", small:"小", big:"大", happy:"开心",
    tired:"疲倦", busy:"忙碌", ready:"准备好", difficult:"困难", easy:"容易",
    hungry:"饿", beautiful:"漂亮", interesting:"有趣", cold:"冷", hot:"热"
  };
  const times = {
    today:"今天", yesterday:"昨天", tonight:"今晚", tomorrow:"明天",
    "every day":"每天", "last night":"昨晚", "this morning":"今早", "at night":"在夜里"
  };
  const prepositions = {in:"在", at:"在", on:"在", to:"到", near:"在附近", after:"在……之后", before:"在……之前"};
  const lower = words.map(word => word.toLowerCase());
  const label = term => Object.hasOwn(nouns, term) ? nouns[term] : undefined;

  function nounPhrase(tokens) {
    if (tokens.length === 1) return label(tokens[0]);
    const noun = label(tokens[tokens.length - 1]);
    if (!noun) return null;
    const modifiers = tokens.slice(0, -1);
    const classifiers = {cat:"只", dog:"只", book:"本", door:"扇", movie:"部", school:"所"};
    const unit = classifiers[tokens[tokens.length - 1]] ?? "个";
    const determiners = {a:"一" + unit, an:"一" + unit, the:"", my:"我的", your:"你的",
      our:"我们的", this:"这" + unit, that:"那" + unit};
    const determiner = Object.hasOwn(determiners, modifiers[0]) ? determiners[modifiers.shift()] : "";
    if (modifiers.some(word => !Object.hasOwn(adjectives, word))) return null;
    return determiner + modifiers.map(word => adjectives[word] + "的").join("") + noun;
  }

  const verbIndex = lower.findIndex((word, index) => index > 0 && Object.hasOwn(verbs, word));
  if (verbIndex < 1) return null;
  const subjectMeaning = nounPhrase(lower.slice(0, verbIndex));
  if (!subjectMeaning) return null;
  const subject = words.slice(0, verbIndex).join(" ");
  const verb = words[verbIndex];
  const linking = ["am", "is", "are", "was", "were"].includes(lower[verbIndex]);
  let end = words.length;
  let adjunct = null;
  for (let index = verbIndex + 1; index < words.length; index++) {
    const remainder = lower.slice(index).join(" ");
    const preposition = lower[index];
    const target = nounPhrase(lower.slice(index + 1));
    if (Object.hasOwn(times, remainder) || (Object.hasOwn(prepositions, preposition) && target)) {
      const time = Object.hasOwn(times, remainder) || ["after", "before"].includes(preposition) ||
        ["morning", "afternoon", "evening", "monday", "tuesday"].includes(lower.at(-1));
      const meaning = times[remainder] ?? (preposition === "near" ? "在" + target + "附近"
        : preposition === "after" ? "在" + target + "之后" : preposition === "before" ? "在" + target + "之前"
        : prepositions[preposition] + target);
      adjunct = {text:words.slice(index).join(" "), role:time ? "时间状语" : "地点状语",
        meaning, function:time ? "说明主句动作发生的时间。" : "说明主句动作发生的位置或方向。",
        kind:"adverb", depth:0, core:false, head:verb};
      end = index;
      break;
    }
  }
  const rest = lower.slice(verbIndex + 1, end);
  const adjective = rest.length === 1 && Object.hasOwn(adjectives, rest[0]) ? adjectives[rest[0]] : null;
  const complement = (linking && adjective) || nounPhrase(rest);
  const intransitive = ["walk", "walks", "walked", "run", "runs", "ran", "went", "go", "goes",
    "work", "works", "worked", "sleep", "sleeps", "slept", "arrived", "arrive", "arrives",
    "read", "reads", "study", "studies", "studied", "eat", "eats", "ate", "drink", "drinks", "drank"];
  if ((rest.length && !complement) || (!rest.length && !intransitive.includes(lower[verbIndex]))) return null;
  if (rest.length && ["sleep", "sleeps", "slept", "arrive", "arrives", "arrived", "go", "goes", "went"].includes(lower[verbIndex])) return null;
  const segments = [
    {text:subject, role:"主语", meaning:subjectMeaning, function:"说明主句描述的对象，或执行动作的人或事物。", kind:"subject", depth:0, core:true, head:verb},
    {text:verb, role:linking ? "系动词" : "谓语动词", meaning:verbs[lower[verbIndex]],
      function:linking ? "连接主语和表语，说明主语的身份或状态。" : "表示主语所做的动作或所处的状态。",
      kind:"predicate", depth:0, core:true, head:subject}
  ];
  if (complement) segments.push({text:words.slice(verbIndex + 1, end).join(" "),
    role:linking ? "表语" : "宾语", meaning:complement,
    function:linking ? "在系动词之后说明主语的身份或状态。" : "在动词之后说明动作涉及的人或事物。",
    kind:"predicate", depth:0, core:true, head:verb});
  if (adjunct) segments.push(adjunct);
  const coreMeaning = linking && adjective ? adjective : verbs[lower[verbIndex]].split("／")[0] + (complement ?? "");
  const destination = adjunct && lower[end] === "to";
  const verbMeaning = verbs[lower[verbIndex]].split("／")[0];
  const translation = destination
    ? subjectMeaning + coreMeaning.replace(/^去了?$/, "").replace(/了$/, "") +
      adjunct.meaning.replace(/^到/, verbMeaning.endsWith("了") ? "到了" : "到")
    : subjectMeaning + (adjunct ? adjunct.meaning : "") + coreMeaning;
  return {id:"local-" + normalized(cleaned), title:"自定义句子", sentence:cleaned,
    level:0, tag:"规则拆解", translation:translation + "。", segments};
}
