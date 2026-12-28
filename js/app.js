/* 页面逻辑：所有按钮点了会发生什么、页面显示什么，都在这个文件里。
   setup() 里定义的变量和函数，最后 return 出去，index.html 里的模板才能用到。 */
/* 去掉几张词表自带的"隐藏内容"。
   JavaScript 里每个 { } 天生就带着 constructor 这类内置的名字，所以查 DICT["constructor"] 时，
   拿到的不是"没有这个词"，而是一个内置函数，后面的代码就会报错（查 constructor 这个单词时会出问题）。
   设成 null 以后，表里就只剩我们自己写的单词了。 */
[DICT, FORM, NU, IPA, EX, XE, XP, CAT, DET].forEach((table) => Object.setPrototypeOf(table, null));

const { createApp, ref, computed, watch } = Vue;
createApp({
  setup() {
    /* ---------- 皮肤 ----------
       所有皮肤的名单，弹窗里就按这个顺序显示。
         id     存进浏览器的名字，也对应 css/skins.css 里的 skin-名字
         main   小色块上半边的颜色（主色）
         paper  小色块下半边的颜色（底色） */
    const SKINS = [
      { id: "herb", name: "草木", desc: "植物图鉴，米白配浅绿", main: "#4e6b59", paper: "#f4f0e4" },
      { id: "ox", name: "书卷", desc: "深蓝配金色", main: "#14213d", paper: "#f5efe2" },
      { id: "classic", name: "经典", desc: "黑金，会跟着手机的深色模式变", main: "#1d1d1f", paper: "#f4ecd9" },
    ];
    // 读出上次选的皮肤。没存过，或者存的名字不在名单里，就用书卷
    const readSkin = () => {
      try {
        const saved = localStorage.getItem("ieltsSkin");
        return SKINS.some((s) => s.id === saved) ? saved : "ox";
      } catch (e) {
        return "ox"; // 有的浏览器不让读存储
      }
    };
    const skin = ref(readSkin()); // 现在用的是哪一套
    const skinOpen = ref(false); // 选皮肤的弹窗开着没有
    const skinName = computed(() => SKINS.find((s) => s.id === skin.value).name); // 首页按钮上显示的名字

    // 换皮肤：给 <html> 换上对应的 class，CSS 看到 class 变了，整个网站的样子就跟着变
    const applySkin = (id) => {
      const root = document.documentElement; // 就是 <html> 这个标签
      // toggle 的第二个参数是 true 就加上这个 class，是 false 就去掉
      root.classList.toggle("skin-ox", id !== "classic"); // 草木也借用书卷的版式，所以除了经典都要加
      root.classList.toggle("skin-herb", id === "herb"); // 草木自己的颜色、字体和植物图案
      // 经典皮肤跟着手机的深浅色变；书卷和草木固定用浅色
      if (id === "classic") root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", "light");
      skin.value = id; // 首页按钮上的名字跟着变
      try {
        localStorage.setItem("ieltsSkin", id); // 记住选择，下次打开还是这一套
      } catch (e) {} // 有的浏览器不让存，那就只在这次有效
    };
    /* ---------- 草木皮肤：首页飘落的叶子 ----------
       一行就是一片叶子，想多几片就多加几行，想少就删掉几行。
         kind   哪种叶子：green 绿叶 / slim 细叶 / ginkgo 银杏 / orange 红褐叶
         left   从屏幕左边百分之几的地方落下
         size   大小（像素）
         fall   从顶上落到底下要几秒，数字越大越慢
         sway   左右摇摆一个来回要几秒
         start  一打开页面时，这片叶子已经落了几秒。每片都不同，就不会一起从顶上掉下来
         front  true 飘在卡片前面；不写就从卡片后面飘过，有远有近才有层次 */
    const LEAVES = [
      { kind: "green", left: 6, size: 20, fall: 22, sway: 5, start: 3 },
      { kind: "ginkgo", left: 21, size: 18, fall: 26, sway: 6, start: 15 },
      { kind: "slim", left: 36, size: 20, fall: 21, sway: 4.6, start: 9 },
      { kind: "orange", left: 49, size: 18, fall: 25, sway: 5.4, start: 20 },
      { kind: "green", left: 64, size: 18, fall: 23, sway: 5.8, start: 6 },
      { kind: "ginkgo", left: 79, size: 20, fall: 27, sway: 5.2, start: 18 },
      { kind: "slim", left: 93, size: 20, fall: 20, sway: 4.8, start: 12 },
      { kind: "ginkgo", left: 14, size: 26, fall: 17, sway: 4.4, start: 7, front: true },
      { kind: "orange", left: 70, size: 24, fall: 19, sway: 5, start: 2, front: true },
      { kind: "green", left: 88, size: 26, fall: 18, sway: 4.6, start: 11, front: true },
      { kind: "slim", left: 44, size: 26, fall: 20, sway: 5.2, start: 15, front: true },
    ];
    const lang = ref("uk"),
      view = ref("home"),
      artIdx = ref(0),
      quiz = ref(false),
      q = ref(""),
      shown = ref({});
    const T = (s) => s; // 以前切到美音时会把英式拼写换成美式（colour→color）；现在全站只用英式，原样返回
    const pick = (L) => {
      const sc = (v) =>
        (/natural|neural|premium|enhanced|online/i.test(v.name) ? 4 : 0) +
        (/google|samantha|daniel|serena|libby|sonia|aria|jenny|ava|allison|kate|oliver/i.test(v.name)
          ? 2
          : 0) +
        (v.localService ? 0 : 1);
      return speechSynthesis
        .getVoices()
        .filter((v) => v.lang.replace("_", "-") === L)
        .sort((a, b) => sc(b) - sc(a))[0];
    };
    const playing = ref("");
    /* ===== 登录（B 步）：Google 登录的前端部分 ===== */
    // 公开的 Client ID（不是密码，可以写在前端），告诉 Google「是哪个网站在请求登录」
    const GOOGLE_CLIENT_ID = "575466444996-0fbl5i1mdfp7b4rmv80kiec6j954d46c.apps.googleusercontent.com";
    // 后端地址：本机预览时连你电脑上的 Spring Boot（8080 端口）；线上后端还没部署，先留空
    const API_BASE = ["localhost", "127.0.0.1"].includes(location.hostname)
      ? "http://localhost:8080"
      : "https://ielts-backend-node.vercel.app";
    // 页面一打开就悄悄叫醒后端和数据库（免费版会休眠），不等结果、失败也不管
    // ===== 「正在请求数据…」悬浮框的数据来源 =====
    // 原理：把浏览器自带的 fetch 换成一个"包装版"。凡是发往我们后端（API_BASE）的请求，发出时计数 +1，
    // 不管成功、失败还是超时，结束时一定 -1（finally）。所以 net.n > 0 就等于"现在有后端请求还没回来"。
    // net 是 Vue.reactive 对象：数字一变，用到它的界面会自动更新。
    // /health 是页面打开时悄悄叫醒后端的预热请求，不让用户等，所以不计数。
    // /page-state 是进出列表页时记位置用的，在背后悄悄做就行，用户不用等它，所以也不计数、不弹提示。
    const net = Vue.reactive({ n: 0 });
    const rawFetch = window.fetch.bind(window);
    window.fetch = function (u, o) {
      const mine =
        typeof u === "string" &&
        API_BASE &&
        u.indexOf(API_BASE) === 0 &&
        u.indexOf("/health") < 0 &&
        u.indexOf("/stats/") < 0 &&
        u.indexOf("/page-state") < 0;
      if (!mine) return rawFetch(u, o);
      net.n++;
      return rawFetch(u, o).finally(() => {
        net.n--;
      });
    };
    const netShow = Vue.ref(false);
    let netT = 0;
    // 只有请求持续超过 0.3 秒才显示悬浮框（很快回来的请求不闪一下）；回到 0 立刻消失
    Vue.watch(
      () => net.n,
      (n) => {
        clearTimeout(netT);
        if (n > 0) {
          netT = setTimeout(() => {
            netShow.value = true;
          }, 300);
        } else netShow.value = false;
      },
    );
    if (API_BASE) {
      try {
        fetch(API_BASE + "/health", { cache: "no-store" }).catch(() => {});
      } catch (e) {}
    }
    // ===== 首页显示用户人数 =====
    // 后端新增了公开接口 GET /stats/users，返回 { users: 数字 }（数据库里 app_user 表的行数，不含任何个人信息）。
    // userCount 是响应式变量：一开始是 null（不显示），请求成功拿到数字后，页面上"N users"自动出现。
    // 请求失败（后端休眠/断网）就静默忽略、不显示——人数只是装饰，不能影响别的功能；上面的 net 计数也跳过了 /stats/，不会弹"请求数据中"。
    const userCount = Vue.ref(null);
    if (API_BASE) {
      try {
        fetch(API_BASE + "/stats/users", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && typeof d.users === "number") userCount.value = d.users;
          })
          .catch(() => {});
      } catch (e) {}
    }
    // 开关：true = 显示登录入口。想临时隐藏，把它改成 false 即可
    const loginOn = true;
    const loginOpen = ref(false); // 登录弹窗开没开
    const authUser = ref(null); // 登录后的用户信息 { name, email, picture }，没登录是 null
    const loginMsg = ref(""); // 出错时给用户看的提示
    const verifyMsg = ref(""); // 后端验证的进度/结果，显示在弹窗里
    let idToken = ""; // Google 发来的「证明书」；下一步（C）会把它发给后端验证
    let gsiReady = false; // Google 的脚本是否已经初始化过
    // 证明书（JWT）是三段用 . 连起来的，中间一段是用户信息（base64url 编码的 JSON），这里只是读出来显示
    const decodeJwt = (t) => {
      const b = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
      return JSON.parse(
        decodeURIComponent(
          Array.from(bin, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""),
        ),
      );
    };
    // 用户在 Google 弹窗里确认后，Google 会调用这个函数，resp.credential 就是证明书
    const onGoogle = async (resp) => {
      try {
        idToken = resp.credential;
        const p = decodeJwt(idToken);
        authUser.value = { name: p.name || p.email, email: p.email, picture: p.picture || "" };
        loginMsg.value = "";
      } catch (e) {
        loginMsg.value = "登录信息读取失败，请重试";
        return;
      }
      // 把证明书发给后端：后端会向 Google 的公钥核对签名，确认是真的，再找到或新建这个用户
      if (!API_BASE) {
        verifyMsg.value = "后端还没上线，目前只能在本机（localhost）测试后端验证。";
        return;
      }
      verifyMsg.value = "正在请求后端验证…";
      try {
        const r = await fetch(API_BASE + "/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        });
        if (!r.ok) {
          verifyMsg.value = "后端验证没有通过（状态码 " + r.status + "）。";
          return;
        }
        const d = await r.json(); // 后端返回 { token: "我们自己发的通行证", user: {...} }
        const u = d.user;
        authUser.value = { name: u.name || u.email, email: u.email, picture: u.picture || "" };
        saveToken(d.token); // 存进 localStorage：刷新页面后还能用它恢复登录
        saveUser(authUser.value); // 用户资料也缓存一份：刷新后界面立刻显示已登录
        loadFavs(); // 登录成功后，取回这个账号的收藏
        loadPlaceIfOpen(); // 如果人正好停在列表页，取回上次的位置
        verifyMsg.value =
          "后端验证通过，用户编号 #" + u.id + "。已拿到我们自己的 token 并保存，刷新页面会自动恢复登录。";
        loginOpen.value = false;
        toast("登录成功");
        goHome(); // 登录成功：关掉登录窗，提示一下，回到首页
      } catch (e) {
        verifyMsg.value = "连不上后端：请确认 Spring Boot 正在运行（localhost:8080），并且已配置 CORS。";
      }
    };
    // 需要时才加载 Google 的脚本，不影响页面平时的打开速度和离线使用
    const loadGsi = () =>
      new Promise((ok, no) => {
        if (window.google && google.accounts && google.accounts.id) return ok();
        const el = document.createElement("script");
        el.src = "https://accounts.google.com/gsi/client";
        el.async = true;
        el.onload = ok;
        el.onerror = no;
        document.head.appendChild(el);
      });
    const openLogin = async () => {
      loginOpen.value = true;
      loginMsg.value = "";
      if (authUser.value) return;
      try {
        await loadGsi();
      } catch (e) {
        loginMsg.value = "连不上 Google，请检查网络后再试";
        return;
      }
      if (!gsiReady) {
        google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogle });
        gsiReady = true;
      }
      await Vue.nextTick(); // 等弹窗里的 #gbtn 画出来，再让 Google 把按钮放进去
      const box = document.getElementById("gbtn");
      if (box)
        google.accounts.id.renderButton(box, {
          theme: "outline",
          size: "large",
          text: "signin_with",
          width: 280,
        });
    };
    const doLogout = () => {
      if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
      authUser.value = null;
      idToken = "";
      verifyMsg.value = "";
      loginOpen.value = false;
      clearToken();
      clearUser(); // token 和缓存的用户资料也一起删掉
      favs.value = [];
      favState.value = "idle"; // 收藏是账号的，退出后清空显示
    };
    /* ===== C3：我们自己的 token 存在 localStorage，刷新页面后靠它恢复登录 ===== */
    // localStorage 在隐私模式等情况下可能报错，所以每次读写都包一层 try/catch
    const TOKEN_KEY = "ielts_token";
    const saveToken = (t) => {
      try {
        localStorage.setItem(TOKEN_KEY, t);
      } catch (e) {}
    };
    const loadToken = () => {
      try {
        return localStorage.getItem(TOKEN_KEY) || "";
      } catch (e) {
        return "";
      }
    };
    const clearToken = () => {
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch (e) {}
    };
    // 页面启动时：如果存着 token，就带着它去问后端「我是谁」
    // 【为什么要改成这样】Vercel 的后端是"无服务器函数"，一段时间没人访问会休眠，下一次请求要"冷启动"
    //   （启动 Node + 连数据库，可能要好几秒，甚至第一次就失败返回 5xx/超时）。
    //   以前的写法：/me 一失败就当作"没登录"，页面上就显示成未登录，看起来像"刷新就掉登录"。
    // 现在的做法（三层保护）：
    //   ① 用户资料（名字/邮箱/头像）也缓存在 localStorage（USER_KEY）。刷新后先立刻用缓存把界面显示成"已登录"，不用等后端；
    //   ② 再去后端 /me 核实。网络失败 / 5xx（服务器还在冷启动）→ 等一会儿自动重试，最多 4 次，期间保持已登录显示；
    //   ③ 只有后端明确回 401（token 真的无效/过期）才清掉 token 和缓存，并提示用户重新登录（同时把状态码提示出来，方便排查）。
    const USER_KEY = "ielts_user";
    const saveUser = (u) => {
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(u));
      } catch (e) {}
    };
    const loadUser = () => {
      try {
        return JSON.parse(localStorage.getItem(USER_KEY) || "null");
      } catch (e) {
        return null;
      }
    };
    const clearUser = () => {
      try {
        localStorage.removeItem(USER_KEY);
      } catch (e) {}
    };
    // 【真正的原因】/me、/health 这类 GET 响应会被浏览器缓存（再次请求时服务器回 304 Not Modified）。
    //   而缓存里存的"允许跨域的网站"是 jlpt 站的，雅思站拿来用就对不上，被浏览器拦成 CORS 错误 → Failed to fetch → 看起来像没登录。
    //   所以所有访问后端的请求都加 cache:"no-store"，每次都向服务器要新的。
    const restoreLogin = async () => {
      const t = loadToken();
      if (!t || !API_BASE) return;
      const cached = loadUser();
      if (cached) authUser.value = cached; // ① 先用缓存把界面显示成已登录
      // 【这次修的 bug】以前这里不管收藏页，favState 一直是 "idle"（未加载）：
      // 后端休眠时 /me 要重试好几次（最长约 9 秒），这期间点进收藏本，页面当成"没有收藏"显示空白；
      // 如果 4 次都失败，收藏更是永远不会加载，刷新也一样空。现在：
      // ① 一开始就标成 "loading"（收藏页会显示"加载中"，而不是空白）；
      // ② 4 次都没连上，标成 "err"，收藏页显示错误和「重试」按钮；
      // ③ 整个过程（包括重试之间的等待）都让 net.n 加 1，悬浮框全程显示，不会在等待间隙消失。
      // restoreLogin() 在 setup 里比 favOn / favState 的定义更早被调用（那两个变量还没"出生"，现在碰它们会报错）。
      // 所以先 await 一下：把后面的代码推迟到 setup 全部跑完之后（下一个微任务）再执行，这时它们都已经定义好了。
      await Promise.resolve();
      if (favOn) favState.value = "loading";
      net.n++;
      try {
        await restoreLoginTry(t);
      } finally {
        net.n--;
      }
    };
    const restoreLoginTry = async (t) => {
      for (let i = 0; i < 4; i++) {
        // ② 最多试 4 次（间隔 0 / 1.5 / 3 / 4.5 秒）
        if (i) await new Promise((ok) => setTimeout(ok, 1500 * i));
        try {
          const r = await fetch(API_BASE + "/me", {
            cache: "no-store",
            headers: { Authorization: "Bearer " + t },
          }); // 请求头格式：Authorization: Bearer xxxx
          if (r.ok) {
            const u = await r.json();
            const me = { name: u.name || u.email, email: u.email, picture: u.picture || "" };
            authUser.value = me;
            saveUser(me);
            verifyMsg.value = "已用保存的 token 自动恢复登录，用户编号 #" + u.id + "。";
            loadFavs();
            loadPlaceIfOpen(); // 如果人正好停在列表页，取回上次的位置
            return;
          }
          if (r.status === 401) {
            // ③ 明确无效：这才真的退出登录
            clearToken();
            clearUser();
            authUser.value = null;
            favs.value = [];
            favState.value = "idle";
            console.warn("[restoreLogin] /me 返回 401，token 无效或已过期");
            toast("登录已失效（401），请重新登录");
            return;
          }
          console.warn("[restoreLogin] /me 返回 " + r.status + "，稍后重试"); // 5xx 等：服务器还没准备好，重试
        } catch (e) {
          console.warn("[restoreLogin] 连不上后端，稍后重试", e);
        } // 网络错误 / CORS 失败：同样重试，不删 token
      }
      // 4 次都没成功：保持已登录显示，但收藏页给出错误提示和重试按钮（点重试会直接再拉一次收藏）
      favErr.value = "后端还没醒来，收藏没有加载，点「重试」";
      favState.value = "err";
    };
    restoreLogin();
    const mk = (s) => {
      const u = new SpeechSynthesisUtterance(s);
      const k = playing.value;
      u.onerror = u.onend = () => {
        if (playing.value === k) playing.value = "";
      };
      return u;
    };
    const sayText = (t, ev) => {
      ev.stopPropagation();
      if (!window.speechSynthesis) return;
      if (playing.value === t) {
        speechSynthesis.cancel();
        playing.value = "";
        return;
      }
      speechSynthesis.cancel();
      playing.value = t;
      const u = mk(T(t.replace(/\*\*/g, "")));
      u.lang = "en-GB";
      const v = pick(u.lang);
      if (v) u.voice = v;
      u.rate = 0.92;
      speechSynthesis.speak(u);
    };
    if (window.speechSynthesis) {
      speechSynthesis.getVoices();
      const _sp = speechSynthesis.speak.bind(speechSynthesis);
      let tok = 0;
      /* 预先生成的英音 AI 语音（Sonia）：有对应 mp3 就播，没有就退回系统发音 */
      const AUDB = window.__AUDB || "https://audio.goenkon.com/";
      let CLIPS = true;
      const AUD = new Audio();
      AUD.preload = "auto";
      let aTok = 0;
      let WAC = null,
        WSRC = null,
        WLAST = 0,
        WNEW = false;
      const WBUF = new Map();
      const wkill = () => {
        try {
          if (WSRC) {
            WSRC.onended = null;
            try {
              WSRC.stop();
            } catch (e) {}
            WSRC = null;
          }
        } catch (e) {}
        try {
          if (WAC) WAC.close();
        } catch (e) {}
        WAC = null;
      };
      /* iOS 熄屏/后台回来后，音频环境可能显示 running 却是哑的：状态不可信。闲置超过 20 秒、或从后台回来，就直接新建一个 */
      const ac = () => {
        try {
          const now = Date.now();
          if (
            WAC &&
            (WAC.state === "closed" || WAC.state === "interrupted" || (WLAST && now - WLAST > 20000))
          )
            wkill();
          if (!WAC) {
            try {
              if (navigator.audioSession) navigator.audioSession.type = "playback";
            } catch (e) {}
            /* iOS：播 AI 语音时让网页音频不受静音键影响；播系统语音前会还原 */ const C =
              window.AudioContext || window.webkitAudioContext;
            if (C) {
              WAC = new C();
              WNEW = true;
              try {
                const sb = WAC.createBuffer(1, 1, 22050),
                  ss = WAC.createBufferSource();
                ss.buffer = sb;
                ss.connect(WAC.destination);
                ss.start(0);
              } catch (e) {}
            }
          }
          WLAST = now;
          if (WAC && WAC.state !== "running") {
            const r = WAC.resume();
            if (r && r.catch) r.catch(() => {});
          }
        } catch (e) {}
        return WAC;
      };
      const fnv = (s) => {
        let h = 0xcbf29ce484222325n;
        const b = new TextEncoder().encode(s);
        for (const x of b) {
          h ^= BigInt(x);
          h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
        }
        return h.toString(16).padStart(16, "0");
      };
      const clipUrl = (t) =>
        AUDB +
        fnv(
          String(t)
            .replace(/\*\*|\+\+/g, "")
            .replace(/’/g, "'")
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean)
            .join(" ")
            .replace(/^([^\s]+?)'+$/, "$1"),
        ) +
        ".mp3";
      const _cn = speechSynthesis.cancel.bind(speechSynthesis);
      speechSynthesis.cancel = () => {
        aTok++;
        try {
          AUD.onended = AUD.onerror = null;
          AUD.pause();
        } catch (e) {}
        try {
          if (WSRC) {
            WSRC.onended = null;
            WSRC.stop();
            WSRC = null;
          }
        } catch (e) {}
        _cn();
      };
      const back2 = () => {
        try {
          wkill();
        } catch (e) {}
        try {
          if (navigator.audioSession) navigator.audioSession.type = "auto";
        } catch (e) {}
        try {
          speechSynthesis.cancel();
        } catch (e) {}
        try {
          AUD.pause();
        } catch (e) {}
      };
      /* 语音存在 IndexedDB 里（键=编号，值=mp3 数据）。实测 iPhone 上 Cache API 冷启动要近 10 秒，IndexedDB 只要几毫秒 */
      const IDBN = "ielts_clips";
      let IDBPm = null;
      const idbOpen = () =>
        IDBPm ||
        (IDBPm = new Promise((res, rej) => {
          const q = indexedDB.open(IDBN, 1);
          q.onupgradeneeded = () => {
            q.result.createObjectStore("c");
          };
          q.onsuccess = () => {
            const db = q.result;
            db.onversionchange = () => {
              try {
                db.close();
              } catch (e) {}
              IDBPm = null;
            };
            res(db);
          };
          q.onerror = () => {
            IDBPm = null;
            rej(q.error);
          };
        }));
      const idbGet = (id) =>
        idbOpen().then(
          (db) =>
            new Promise((res, rej) => {
              const r = db.transaction("c").objectStore("c").get(id);
              r.onsuccess = () => res(r.result);
              r.onerror = () => rej(r.error);
            }),
        );
      window.__idbOpen = idbOpen;
      window.__idbGet = idbGet;
      window.__idbPut = (pairs) =>
        idbOpen().then(
          (db) =>
            new Promise((res, rej) => {
              const tx = db.transaction("c", "readwrite");
              const st = tx.objectStore("c");
              pairs.forEach((p) => st.put(p[1], p[0]));
              tx.oncomplete = () => res();
              tx.onerror = () => rej(tx.error);
              tx.onabort = () => rej(tx.error || new Error("abort"));
            }),
        );
      window.__idbKeys = () =>
        idbOpen().then(
          (db) =>
            new Promise((res, rej) => {
              const r = db.transaction("c").objectStore("c").getAllKeys();
              r.onsuccess = () => res(r.result);
              r.onerror = () => rej(r.error);
            }),
        );
      /* 删除全部语音：把存语音的整个数据库删掉。
         返回 true  = 浏览器确认已经删完；
         返回 false = 等了 5 秒还没删完，多半是别的标签页也开着本站、正占着语音库。
                      这时删除是在"排队"，那个页面一关，浏览器会接着删。
         真的出错会往外抛，由调用的地方告诉用户，不能假装成功。 */
      window.__idbDrop = async () => {
        try {
          const db = await idbOpen();
          db.close(); // 自己先松手，不然会挡住自己
        } catch (e) {} // 打不开也没关系，下面照样可以删
        IDBPm = null; // 旧的连接作废，下次要用时重新打开
        return new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase(IDBN);
          request.onsuccess = () => resolve(true); // 只有这里才算真的删完
          request.onerror = () => reject(request.error || new Error("删除失败"));
          setTimeout(() => resolve(false), 5000); // 最多等 5 秒，不让页面一直卡着
        });
      };
      const FAST = (() => {
        try {
          return localStorage.getItem("ielts_fast") === "1";
        } catch (e) {
          return false;
        }
      })();
      /* 默认关：存储没就绪就等 AI 语音；控制台 localStorage.ielts_fast="1" 可开启"0.7秒没好就先用系统发音" */ let WAKE =
        performance.now();
      window.__probe = null;
      const probe = () => {
        const r = {};
        const ps = [];
        const L = window.__clipLoc;
        const id = L && L.size ? L.values().next().value : null;
        ps.push(
          (async () => {
            const t = performance.now();
            try {
              if (id) await idbGet(id);
            } catch (e) {}
            r.cache = performance.now() - t;
          })(),
        );
        ps.push(
          (async () => {
            const t = performance.now();
            try {
              await navigator.storage.getDirectory();
            } catch (e) {}
            r.dir = performance.now() - t;
          })(),
        );
        Promise.all(ps).then(() => {
          window.__probe = r;
        });
      };
      const warm = () => {
        WAKE = performance.now();
        window.__probe = null;
        try {
          probe();
        } catch (e) {}
      }; /* 预热：回到页面就先把本机语音库打开 */
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          back2();
          warm();
        }
      });
      window.addEventListener("pageshow", () => {
        back2();
        warm();
      });
      setTimeout(warm, 600);
      /* 从后台/熄屏回来：iOS 会把音频环境挂起，重建；系统朗读也可能卡住，清一下 */ window.__clipUrl =
        clipUrl;
      const NOCLIP = new Set();
      const BLOBS = new Map();
      const USEBLOB = false;
      /* 实测手机上「先下载再播放」比直接播放慢，所以默认直接播放 */ let MAN = null;
      try {
        fetch(AUDB + "manifest.txt?v=" + Math.floor(Date.now() / 600000))
          .then((r) => (r.ok ? r.text() : Promise.reject()))
          .then((t) => {
            const s = new Set(t.split(/\s+/).filter(Boolean));
            if (s.size > 100) {
              MAN = s;
              window.__clipMan = s;
            }
          })
          .catch(() => {});
      } catch (e) {}
      /* iOS：系统朗读必须先在一次点击里"解锁"，否则音频文件缺失、过一会儿再退回系统发音时会没有声音 */
      let unlocked = false;
      const unlock = () => {
        if (unlocked) return;
        unlocked = true;
        try {
          AUD.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
          const pr0 = AUD.play();
          if (pr0 && pr0.catch) pr0.catch(() => {});
        } catch (e) {}
        try {
          const u = new SpeechSynthesisUtterance(" ");
          u.volume = 0;
          _sp(u);
        } catch (e) {}
      };
      ["pointerdown", "touchend", "click", "keydown"].forEach((ev) =>
        document.addEventListener(ev, unlock, { capture: true, passive: true }),
      );
      /* 发音计时提示：从顶部滑下，停留约 1 秒；默认隐藏；需要排查时在控制台运行 localStorage.ielts_timing = "1" 再刷新即可打开 */
      const tmToast = (main, sub, hold) => {
        try {
          if (localStorage.getItem("ielts_timing") !== "1") return;
        } catch (e) {
          return;
        }
        let el = document.getElementById("tmtoast");
        if (!el) {
          const st = document.createElement("style");
          st.textContent =
            "#tmtoast{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translate(-50%,-180%);z-index:99999;pointer-events:none;max-width:min(92vw,520px);padding:8px 16px;border-radius:16px;background:linear-gradient(160deg,#34343a,#0e0e10);color:#f0cf8a;box-shadow:0 8px 24px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.12);font:600 13px/1.4 -apple-system,system-ui,sans-serif;text-align:center;opacity:0;transition:transform .34s cubic-bezier(.2,.9,.3,1.08),opacity .25s}#tmtoast.on{transform:translate(-50%,0);opacity:1}#tmtoast small{display:block;white-space:pre-line;margin-top:1px;font-weight:500;font-size:11px;color:rgba(240,207,138,.7)}";
          document.head.appendChild(st);
          el = document.createElement("div");
          el.id = "tmtoast";
          el.setAttribute("aria-hidden", "true");
          document.body.appendChild(el);
        }
        el.textContent = "";
        const m = document.createElement("span");
        m.textContent = main;
        el.appendChild(m);
        if (sub) {
          const sm = document.createElement("small");
          sm.textContent = sub;
          el.appendChild(sm);
        }
        void el.offsetWidth;
        el.classList.add("on");
        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.remove("on"), hold ? 6000 : 1150);
      };
      speechSynthesis.speak = (u) => {
        const my = ++tok;
        let done = false;
        const T0 = performance.now();
        let why = "";
        const ms = (x) => Math.round(x) + "ms";
        const go = () => {
          if (done || my !== tok) return;
          done = true;
          if (!u.voice) {
            const v = pick(u.lang);
            if (v) u.voice = v;
          }
          try {
            u.addEventListener("start", () => {
              const d0 = performance.now() - T0;
              tmToast("系统发音 " + ms(d0), why || "", d0 > 1500);
            });
          } catch (e) {}
          _sp(u);
        };
        const sys = () => {
          try {
            wkill();
            if (navigator.audioSession) navigator.audioSession.type = "auto";
          } catch (e) {}
          /* 系统朗读前先释放网页音频环境，否则 iPhone 上可能有"开始"事件却没声音 */ if (
            speechSynthesis.getVoices().length
          )
            setTimeout(go, 80);
          else {
            speechSynthesis.addEventListener("voiceschanged", () => setTimeout(go, 80), { once: true });
            setTimeout(go, 800);
          }
        };
        if (CLIPS && /^en-GB/i.test(u.lang || "")) {
          let url = "";
          try {
            url = clipUrl(u.text);
          } catch (e) {
            url = "";
          }
          if (url && !(window.__clipLoc && window.__clipLoc.has(url.slice(AUDB.length, -4)))) {
            url = "";
            why = "本机没有语音包";
          } /* 只播本机已下载的语音，没有就用系统发音，不再联网拉取 */ /* 清单里没有 = 没做这条音频，立刻用系统发音，不等网络 */
          if (url && !NOCLIP.has(url)) {
            const k = ++aTok;
            let fb = false;
            ac();
            const back = () => {
              if (k !== aTok || fb) return;
              fb = true;
              AUD.onended = AUD.onerror = null;
              NOCLIP.add(url);
              why = "AI 音频没有或失败，" + ms(performance.now() - T0) + "后退回";
              sys();
            };
            const fin = () => {
              if (k !== aTok) return;
              AUD.onended = AUD.onerror = null;
              if (u.onend) u.onend(new Event("end"));
            };
            let tf = 0,
              cached = false,
              dn = "",
              tOp = 0,
              tMt = 0,
              tBl = 0;
            const dt = () => {
              AUD.onplaying = () => {
                AUD.onplaying = null;
                const tp = performance.now();
                tmToast(
                  "AI 语音 " + ms(tp - T0),
                  dn +
                    (cached
                      ? "普通播放器 · 缓存"
                      : tf
                        ? "普通播放器 · 读本机 " + ms(tf - T0) + " · 起播 " + ms(tp - tf)
                        : "普通播放器 · 直接播放"),
                );
              };
            };
            const direct = () => {
              if (k !== aTok) return;
              dt();
              AUD.onended = fin;
              AUD.onerror = back;
              try {
                AUD.src = url;
                const pr = AUD.play();
                if (pr && pr.catch) pr.catch(back);
              } catch (e) {
                back();
              }
            };
            /* 先把整个小文件下载到内存再播放：iPhone 直接播网络音频要来回探测好几次，很慢 */
            const bl = BLOBS.get(url);
            const playBlob = (b) => {
              if (k !== aTok) return;
              if (!tf) tf = performance.now();
              dt();
              const bu = URL.createObjectURL(b);
              AUD.onended = () => {
                try {
                  URL.revokeObjectURL(bu);
                } catch (e) {}
                fin();
              };
              AUD.onerror = back;
              AUD.src = bu;
              const pr = AUD.play();
              if (pr && pr.catch) pr.catch(back);
            };
            /* Web Audio：把小文件解码成声音数据再直接触发，比 <audio> 播放器启动快（iPhone 上播放器启动要几百毫秒） */
            const playWA = (bb) => {
              const a = ac();
              if (!a) return playBlob(bb);
              const t1 = performance.now();
              const hitB = WBUF.get(url);
              const go2 = (buf) => {
                if (k !== aTok) return;
                const tD = performance.now();
                if (a.state !== "running") {
                  let rr = null;
                  try {
                    rr = a.resume();
                  } catch (e) {}
                  Promise.race([rr || Promise.reject(), new Promise((z) => setTimeout(z, 350))]).then(
                    () => fire2(buf, tD, performance.now()),
                    () => fire2(buf, tD, performance.now()),
                  );
                } else fire2(buf, tD, tD);
              };
              const fire2 = (buf, tD, tR) => {
                if (k !== aTok) return;
                if (a.state !== "running") {
                  dn = "音频环境未就绪(" + a.state + "，等了 " + ms(tR - tD) + ")，已改用普通播放器 · ";
                  playBlob(bb);
                  return;
                }
                try {
                  const sr = a.createBufferSource();
                  sr.buffer = buf;
                  sr.connect(a.destination);
                  if (WSRC) {
                    WSRC.onended = null;
                    try {
                      WSRC.stop();
                    } catch (e) {}
                  }
                  WSRC = sr;
                  sr.onended = () => {
                    if (WSRC === sr) WSRC = null;
                    fin();
                  };
                  const ct0 = a.currentTime,
                    tS = performance.now(),
                    isNew = WNEW;
                  WNEW = false;
                  sr.start(0);
                  let n = 0;
                  const iv = setInterval(() => {
                    n++;
                    if (k !== aTok) {
                      clearInterval(iv);
                      return;
                    }
                    const adv = a.currentTime > ct0 + 0.002;
                    if (adv || n > 190) {
                      clearInterval(iv);
                      const tA = performance.now();
                      const det =
                        (tOp
                          ? "开库 " + ms(tOp - T0) + " · 读取 " + ms(tMt - tOp) + " · 转换 " + ms(tBl - tMt)
                          : "读缓存 " + ms(t1 - T0)) +
                        " · 解码 " +
                        ms(tD - t1) +
                        " · 等环境 " +
                        ms(tR - tD) +
                        " · 出声 " +
                        ms(tA - tS) +
                        (hitB ? " · 已缓存" : "") +
                        (isNew ? " · 新建" : "") +
                        " · " +
                        a.state +
                        "\n唤醒时读库 " +
                        (window.__probe
                          ? ms(window.__probe.cache) + " · 目录 " + ms(window.__probe.dir)
                          : "探测中") +
                        " · 距唤醒 " +
                        Math.round((performance.now() - WAKE) / 1000) +
                        " 秒";
                      if (adv) tmToast("AI 语音 " + ms(tA - T0), det, tA - T0 > 1500);
                      else {
                        dn = "音频时钟没走(疑似哑了)，已改用普通播放器 · ";
                        try {
                          sr.onended = null;
                          sr.stop();
                        } catch (e) {}
                        wkill();
                        playBlob(bb);
                      }
                    }
                  }, 8);
                } catch (e) {
                  playBlob(bb);
                }
              };
              if (hitB) {
                go2(hitB);
                return;
              }
              bb.arrayBuffer()
                .then(
                  (ab) =>
                    new Promise((res, rej) => {
                      const r = a.decodeAudioData(ab, res, rej);
                      if (r && r.catch) r.catch(rej);
                    }),
                )
                .then((buf) => {
                  WBUF.set(url, buf);
                  if (WBUF.size > 300) WBUF.delete(WBUF.keys().next().value);
                  go2(buf);
                })
                .catch(() => playBlob(bb));
            };
            try {
              if (bl) {
                cached = true;
                playWA(bl);
              } else if (!USEBLOB) {
                /* 本机语音包：页面直接读缓存，不经过 Service Worker（它休眠后唤醒要几百毫秒） */
                const cp = window.indexedDB ? idbOpen() : Promise.reject();
                /* 手机上本机存储冷启动可能要好几秒：超过 0.7 秒还没就绪，就先用系统发音，存储在后台继续准备，下次点击就是 AI 语音 */
                let late = false;
                const tmLate = !FAST
                  ? 0
                  : setTimeout(() => {
                      if (k !== aTok || fb) return;
                      late = true;
                      fb = true;
                      AUD.onended = AUD.onerror = null;
                      why = "本机存储刚唤醒还没就绪，先用系统发音";
                      sys();
                    }, 700);
                cp.then(() => {
                  clearTimeout(tmLate);
                  if (late) return Promise.reject("late");
                  tOp = performance.now();
                  return idbGet(url.slice(AUDB.length, -4));
                })
                  .then((ab) => {
                    tMt = performance.now();
                    return ab ? new Blob([ab], { type: "audio/mpeg" }) : Promise.reject();
                  })
                  .then((bb) => {
                    tBl = performance.now();
                    BLOBS.set(url, bb);
                    if (BLOBS.size > 200) BLOBS.delete(BLOBS.keys().next().value);
                    playWA(bb);
                  })
                  .catch((er) => {
                    clearTimeout(tmLate);
                    if (late || er === "late") return;
                    try {
                      window.__clipLoc && window.__clipLoc.delete(url.slice(AUDB.length, -4));
                    } catch (e) {}
                    back();
                  });
              } else
                fetch(url)
                  .then((r) => {
                    if (r.status === 404 || r.status === 403) {
                      NOCLIP.add(url);
                      throw new Error("none");
                    }
                    if (!r.ok) throw new Error("bad");
                    return r.blob();
                  })
                  .then((bb) => {
                    BLOBS.set(url, bb);
                    if (BLOBS.size > 300) BLOBS.delete(BLOBS.keys().next().value);
                    playBlob(bb);
                  })
                  .catch((err) => {
                    if (err && err.message === "none") back();
                    else direct();
                  });
            } catch (e) {
              direct();
            }
            return;
          }
        }
        sys();
      };
    }
    const act = ref({});
    const cur = (k) => act.value[k] || k;
    const speakWord = (w) => {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      playing.value = "";
      const u = new SpeechSynthesisUtterance(T(w));
      u.lang = "en-GB";
      const v = pick(u.lang);
      if (v) u.voice = v;
      u.rate = 0.92;
      speechSynthesis.speak(u);
    };
    /* 例句下方短语标签的发音：标签上显示的是例句里的原样写法（比如 "shot up"），但语音包是按词库标准写法生成的（"shoot up"），
       拿 "shot up" 去本机找语音找不到，就退回了系统发音——这就是"shot up 是系统语音、不是 AI 语音"的原因。
       现在：先看显示的写法本机有没有 AI 语音，有就念它；没有、而标准写法有，就念标准写法（AI 语音）；两个都没有才用系统发音。
       shown = 标签上显示的文字；base = 词库里的标准写法（exCh 返回的 c[3]）。 */
    const speakPh = (shown, base) => {
      const loc = window.__clipLoc; // 本机已下载的语音编号集合（下载语音包时记下的）
      const id = (t) => {
        try {
          return window.__clipUrl(T(t)).split("/").pop().slice(0, -4);
        } catch (e) {
          return "";
        }
      }; // 和播放时同一套算法：文字 → 编号
      let w = shown;
      if (loc && base && base !== String(shown).toLowerCase() && !loc.has(id(shown)) && loc.has(id(base)))
        w = base;
      speakWord(w);
    };
    const pickSyn = (w, ev, key) => {
      if (quiz.value && !shown.value[key]) return;
      ev.stopPropagation();
      act.value[key] = w;
      shown.value[key] = true;
      speakWord(w);
    };
    const pickHead = (key, ev) => {
      ev.stopPropagation();
      act.value[key] = key;
      shown.value[key] = true;
      speakWord(key);
    };
    const IR = {
      fallen: "fall",
      rose: "rise",
      drawn: "draw",
      grown: "grow",
      shown: "show",
      undergone: "undergo",
    };
    const pg = (p) =>
      p
        .replace(/\.$/, "")
        .split("/")
        .map((x) =>
          /^v/.test(x) || x === "aux"
            ? "v"
            : x === "a" || x === "adj"
              ? "adj"
              : x === "ad" || x === "adv"
                ? "adv"
                : /^(n|pl)$/.test(x)
                  ? "n"
                  : /^(art|det)$/.test(x)
                    ? "art"
                    : x,
        );
    const W_DET = new Set(
      "the a an this that these those my your his her its our their some any no each every another such many much more most less few several both all other".split(
        " ",
      ),
    );
    const W_PREP = new Set(
      "of in on for with by from about against despite during between among under over through into at as without within across toward towards upon via per".split(
        " ",
      ),
    );
    const W_SUBJ = new Set(
      "to will would can could may might must should shall not cannot do does did i you we they he she it who which people".split(
        " ",
      ),
    );
    const W_NEXT = new Set(
      "of in on for from among between to has have had is are was were will can may might could would should must remains continues and but as".split(
        " ",
      ),
    );
    const tagCache = new Map();
    const ctxPos = (el) => {
      try {
        const pEl = el.closest("p"),
          text = pEl.textContent,
          lw = el.dataset.w.toLowerCase().replace(/’/g, "'");
        let terms = tagCache.get(text);
        if (!terms) {
          terms = [];
          if (window.nlp)
            nlp(text)
              .json()
              .forEach((s, si) =>
                s.terms.forEach((t) =>
                  terms.push({
                    w: (t.normal || t.text).toLowerCase().replace(/[^a-z'’-]/g, ""),
                    tags: t.tags || [],
                    sid: si,
                  }),
                ),
              );
          tagCache.set(text, terms);
        }
        const same = [...pEl.querySelectorAll(".wd")].filter(
          (e) => e.dataset.w.toLowerCase().replace(/’/g, "'") === lw,
        );
        const nth = Math.max(0, same.indexOf(el));
        let idx = -1,
          seen = -1;
        terms.forEach((t, i) => {
          if (t.w === lw && ++seen === nth) idx = i;
        });
        if (idx < 0) idx = terms.findIndex((t) => t.w === lw);
        if (idx < 0) return null;
        if (lw !== "as" && lw !== "per" && W_PREP.has(lw))
          return idx > 0 && /^(is|are|was|were|be|been|am|seems|remains)$/.test(terms[idx - 1].w)
            ? "adj"
            : "prep";
        const prev = idx > 0 ? terms[idx - 1] : null,
          next = terms[idx + 1];
        if (prev) {
          if (W_SUBJ.has(prev.w)) return "v";
          if (W_DET.has(prev.w) || W_PREP.has(prev.w)) return "n";
          if (prev.tags.includes("Adjective")) return "n";
          if (prev.tags.includes("Noun") && prev.tags.includes("Plural") && !/s$/.test(lw)) return "v";
          if (prev.tags.includes("Noun") && prev.tags.includes("Singular") && /[^s]s$/.test(lw)) return "v";
        } else if (next && W_NEXT.has(next.w)) return "n";
        {
          const me = terms[idx];
          if (
            !terms.some(
              (t, i) => i !== idx && t.sid === me.sid && t.tags.includes("Verb") && !/^(a|an|the)$/.test(t.w),
            ) &&
            !(next && /^(is|are|was|were|has|have|had)$/.test(next.w))
          )
            return "v";
        }
        const tg = terms[idx].tags;
        return tg.includes("Verb")
          ? "v"
          : tg.includes("Noun")
            ? "n"
            : tg.includes("Adjective")
              ? "adj"
              : tg.includes("Adverb")
                ? "adv"
                : tg.includes("Preposition")
                  ? "prep"
                  : tg.includes("Conjunction")
                    ? "conj"
                    : tg.includes("Determiner")
                      ? "art"
                      : tg.includes("Pronoun")
                        ? "pron"
                        : null;
      } catch (e) {
        return null;
      }
    };
    const ctxPosT = (text, lw, nth) => {
      try {
        let terms = tagCache.get(text);
        if (!terms) {
          terms = [];
          if (window.nlp)
            nlp(text)
              .json()
              .forEach((s, si) =>
                s.terms.forEach((t) =>
                  terms.push({
                    w: (t.normal || t.text).toLowerCase().replace(/[^a-z'’-]/g, ""),
                    tags: t.tags || [],
                    sid: si,
                  }),
                ),
              );
          tagCache.set(text, terms);
        }
        let idx = -1,
          seen = -1;
        terms.forEach((t, i) => {
          if (t.w === lw && ++seen === nth) idx = i;
        });
        if (idx < 0) idx = terms.findIndex((t) => t.w === lw);
        if (idx < 0) return null;
        if (lw !== "as" && lw !== "per" && W_PREP.has(lw))
          return idx > 0 && /^(is|are|was|were|be|been|am|seems|remains)$/.test(terms[idx - 1].w)
            ? "adj"
            : "prep";
        const prev = idx > 0 ? terms[idx - 1] : null,
          next = terms[idx + 1];
        if (prev) {
          if (W_SUBJ.has(prev.w)) return "v";
          if (W_DET.has(prev.w) || W_PREP.has(prev.w)) return "n";
          if (prev.tags.includes("Adjective")) return "n";
          if (prev.tags.includes("Noun") && prev.tags.includes("Plural") && !/s$/.test(lw)) return "v";
          if (prev.tags.includes("Noun") && prev.tags.includes("Singular") && /[^s]s$/.test(lw)) return "v";
        } else if (next && W_NEXT.has(next.w)) return "n";
        {
          const me = terms[idx];
          if (
            !terms.some(
              (t, i) => i !== idx && t.sid === me.sid && t.tags.includes("Verb") && !/^(a|an|the)$/.test(t.w),
            ) &&
            !(next && /^(is|are|was|were|has|have|had)$/.test(next.w))
          )
            return "v";
        }
        const tg = terms[idx].tags;
        return tg.includes("Verb")
          ? "v"
          : tg.includes("Noun")
            ? "n"
            : tg.includes("Adjective")
              ? "adj"
              : tg.includes("Adverb")
                ? "adv"
                : tg.includes("Preposition")
                  ? "prep"
                  : tg.includes("Conjunction")
                    ? "conj"
                    : tg.includes("Determiner")
                      ? "art"
                      : tg.includes("Pronoun")
                        ? "pron"
                        : null;
      } catch (e) {
        return null;
      }
    };
    const orderLines = (L, g) => {
      if (!g || L.length < 2) return L;
      const a = L.filter((l) => pg(l[0]).includes(g)),
        b = L.filter((l) => !pg(l[0]).includes(g));
      return a.length ? a.concat(b) : L;
    };
    const w0 = (el) => el.dataset.w;
    const ctxLines = (w, L, g) => {
      let out = orderLines(L, g);
      if (g !== "v" || L.some((l) => pg(l[0]).includes("v")) || !/(ed|ing|s)$/.test(w)) return out;
      const lw = w.toLowerCase();
      const bs = [
        FORM[lw],
        lw.replace(/ied$/, "y"),
        lw.replace(/ed$/, ""),
        lw.replace(/ed$/, "e"),
        lw.replace(/([a-z])\1ed$/, "$1"),
        lw.replace(/ing$/, ""),
        lw.replace(/ing$/, "e"),
        lw.replace(/([a-z])\1ing$/, "$1"),
        lw.replace(/ies$/, "y"),
        lw.replace(/es$/, ""),
        lw.replace(/s$/, ""),
      ];
      for (const b of bs) {
        if (!b || b === lw) continue;
        const r = lookup(b);
        if (!r || r[0] === lw) continue;
        const vl = r[2].find((l) => pg(l[0]).includes("v"));
        if (vl) {
          const tag = /ing$/.test(lw) ? "现在分词" : /ed$/.test(lw) ? "过去式/过去分词" : "第三人称单数";
          return [[vl[0], vl[1] + "（" + r[0] + " 的" + tag + "）"]].concat(out);
        }
      }
      return out;
    };
    const lookup = (w) => {
      const lw = w.toLowerCase().replace(/’/g, "'").replace(/s'$/, "s");
      const rev = PAIRS.reduce((t, p) => t.split(p[1]).join(p[0]), lw);
      const got = (x) => {
        const L = [];
        if (DICT[x])
          DICT[x].split("\n").forEach((l) => {
            const k = l.indexOf(" ");
            L.push([l.slice(0, k).replace(/^a\./, "adj."), l.slice(k + 1)]);
          });
        if (NU[x]) {
          const g = pg(NU[x][0]);
          for (let q = L.length - 1; q >= 0; q--) if (pg(L[q][0]).includes(g[0])) L.splice(q, 1);
          L.unshift([NU[x][0], NU[x][1]]);
        }
        return L.length ? [x, L[0], L] : null;
      };
      for (const b of [lw, rev]) {
        const c = [
          b,
          FORM[b],
          IR[b],
          b.replace(/'s$/, ""),
          b.replace(/'$/, ""),
          b.replace(/s$/, ""),
          b.replace(/es$/, ""),
          b.replace(/ed$/, ""),
          b.replace(/d$/, ""),
          b.replace(/ing$/, ""),
          b.replace(/ing$/, "e"),
          b.replace(/ies$/, "y"),
          b.replace(/ied$/, "y"),
          b.replace(/ly$/, ""),
          b.replace(/([a-z])\1ed$/, "$1"),
          b.replace(/([a-z])\1ing$/, "$1"),
          b.replace(/er$/, ""),
          b.replace(/est$/, ""),
          b.replace(/ness$/, ""),
        ];
        for (const x of c) {
          if (!x) continue;
          const r = got(x);
          if (r) return r;
        }
      }
      return null;
    };
    window.__ielts = { ctxPos, lookup, orderLines };
    const wrap = (h) =>
      h.replace(/(<[^>]+>)|([A-Za-z][A-Za-z’'-]*)/g, (m, tag, w) =>
        tag ? tag : '<span class="wd" data-w="' + w + '">' + w + "</span>",
      );
    const tip = ref(null);
    addEventListener(
      "scroll",
      () => {
        tip.value = null;
      },
      { passive: true },
    );
    const clickSay = (e) => {
      const el = e.target.closest(".wd");
      if (el) speakWord(el.dataset.w);
    };
    const tipPos = ref({ x: 0, y: 0 });
    let lastWr = null;
    watch(
      tip,
      (v) => {
        if (!v || !lastWr) return;
        const t = document.querySelector(".tip");
        if (!t) return;
        const hh = t.offsetHeight,
          below = lastWr.bottom - 1;
        {
          const nx = Math.max(8, Math.min(lastWr.left - 6, innerWidth - t.offsetWidth - 8));
          if (nx !== tipPos.value.x) tipPos.value = { ...tipPos.value, x: nx };
        }
        if (below + hh > innerHeight - 8) {
          if (lastWr.top - hh > 8) tipPos.value = { ...tipPos.value, y: lastWr.top + 1, up: true };
          else tipPos.value = { ...tipPos.value, y: Math.max(8, innerHeight - hh - 8), up: false };
        }
      },
      { flush: "post" },
    );
    let tipT = 0;
    let isTouch = false;
    document.addEventListener(
      "pointerdown",
      (e) => {
        isTouch = e.pointerType === "touch";
      },
      true,
    );
    const hideTip = () => {
      if (isTouch) return;
      clearTimeout(tipT);
      tipT = setTimeout(() => {
        tip.value = null;
      }, 200);
    };
    const keepTip = () => clearTimeout(tipT);
    const showTip = (e, k) => {
      const el =
        e.target.closest(".wd") ||
        (e.currentTarget && e.currentTarget.querySelector && e.currentTarget.querySelector(".wd"));
      if (!el) return;
      clearTimeout(tipT);
      {
        const rs = [...el.getClientRects()],
          wr =
            rs.find(
              (q) =>
                e.clientX >= q.left - 2 &&
                e.clientX <= q.right + 2 &&
                e.clientY >= q.top - 2 &&
                e.clientY <= q.bottom + 2,
            ) ||
            rs[0] ||
            el.getBoundingClientRect(),
          up = false;
        lastWr = { top: wr.top, bottom: wr.bottom, left: wr.left };
        tipPos.value = {
          x: Math.max(8, Math.min(wr.left - 6, innerWidth - Math.min(340, innerWidth - 16) - 8)),
          y: up ? wr.top + 1 : wr.bottom - 1,
          up,
        };
      }
      schedIpa(el.dataset.w);
      const r = lookup(el.dataset.w);
      if (r) {
        const L = ctxLines(w0(el), r[2], ctxPos(el));
        tip.value = { k, w: el.dataset.w, base: r[0], pos: L[0][0], zh: L[0][1], more: L.slice(1) };
        return;
      }
      askWord(el, k);
    };
    // 已移除"循环播放"功能：现在播放按钮只播一遍，不再有 looping 状态
    const dyn = {};
    try {
      Object.assign(dyn, JSON.parse(localStorage.getItem("ielts-dyn") || "{}"));
    } catch (e) {}
    let smp = null,
      timer = 0;
    const askWord = (el, k) => {
      const w = el.dataset.w,
        lw = w.toLowerCase();
      if (dyn[lw]) {
        tip.value = { k, w, base: lw, pos: dyn[lw][0], zh: dyn[lw][1] };
        return;
      }
      tip.value = { k, w, base: lw, pos: "", zh: "查询中…" };
      const s = el.closest("p").textContent;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const set = (pos, zh, ol) => {
          if (tip.value && tip.value.w === w) tip.value = { k, w, base: lw, pos, zh, ol: !!ol };
        };
        try {
          const PM = {
            noun: "n.",
            verb: "v.",
            adjective: "adj.",
            adverb: "adv.",
            preposition: "prep.",
            conjunction: "conj.",
            pronoun: "pron.",
            interjection: "interj.",
            determiner: "det.",
          };
          const ctl = new AbortController();
          const to = setTimeout(() => ctl.abort(), 6000);
          const [d, t] = await Promise.all([
            fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(lw), {
              signal: ctl.signal,
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
            fetch(
              "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(lw) + "&langpair=en|zh-CN",
              { signal: ctl.signal },
            )
              .then((r) => r.json())
              .catch(() => null),
          ]);
          clearTimeout(to);
          const m0 = d && d[0] && d[0].meanings && d[0].meanings[0];
          const pos = m0 ? PM[m0.partOfSpeech] || m0.partOfSpeech + "." : "";
          let zh = t && t.responseData && t.responseData.translatedText;
          if (!zh || !/[\u4e00-\u9fff]/.test(zh)) zh = "";
          const en = m0 && m0.definitions && m0.definitions[0] && m0.definitions[0].definition;
          const out = zh || (en ? en.slice(0, 90) : "");
          if (out) {
            dyn[lw] = [pos, out];
            try {
              localStorage.setItem("ielts-dyn", JSON.stringify(dyn));
            } catch (e) {}
            set(pos, out, true);
            return;
          }
        } catch (e) {}
        try {
          if (!window.claude) throw 0;
          smp = smp || (await claude.use("sample"));
          if (!smp) throw 0;
          const r = await smp(
            'Give the part of speech (use n./v./adj./adv./prep./conj./det./pron.) and a concise Chinese meaning of the English word "' +
              w +
              '" as used in this sentence: "' +
              s +
              '". Reply with only JSON like {"pos":"n.","zh":"含义"}',
            { modelTier: "quick" },
          );
          const j = JSON.parse(r.text.match(/\{[\s\S]*\}/)[0]);
          dyn[lw] = [j.pos, j.zh];
          try {
            localStorage.setItem("ielts-dyn", JSON.stringify(dyn));
          } catch (e) {}
          set(j.pos, j.zh);
        } catch (e) {
          set("", "词库里没有，在线也没查到", true);
        }
      }, 350);
    };
    const ipaTick = ref(0);
    let ipaTimer = 0;
    const ipaFor = (lw) => {
      const s = IPA[lw] || (dyn["ipa:" + lw] && dyn["ipa:" + lw][0]);
      return s ? s.split("|")[0] : "";
    }; // 只取英式
    const tipIpa = (t) => {
      ipaTick.value;
      return ipaFor(t.w.toLowerCase());
    };
    const schedIpa = (w) => {
      const lw = w.toLowerCase();
      if (IPA[lw] || dyn["ipa:" + lw]) return;
      clearTimeout(ipaTimer);
      ipaTimer = setTimeout(async () => {
        try {
          if (!window.claude) return;
          smp = smp || (await claude.use("sample"));
          if (!smp) return;
          const r = await smp(
            'Give the IPA transcription of the English word "' +
              w +
              '" in British (RP) pronunciation only. Reply with only JSON like {"uk":"..."} with no slashes.',
            { modelTier: "quick" },
          );
          const j = JSON.parse(r.text.match(/\{[\s\S]*\}/)[0]);
          dyn["ipa:" + lw] = [String(j.uk).replace(/\//g, "")]; // 只存英式
          try {
            localStorage.setItem("ielts-dyn", JSON.stringify(dyn));
          } catch (e) {}
          ipaTick.value++;
        } catch (e) {}
      }, 350);
    };
    const sHtml = (t) => T(t).replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>");
    const exHtml = (k) => T(EX[k][0]).replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>");
    const ipa = (w) => {
      const s = IPA[w];
      return s ? s.split("|")[0] : "";
    }; // 只用英式音标（"|" 后面若还有旧的美式部分，一律不要）
    const say = (w, ev, key) => {
      if (quiz.value && !shown.value[key]) return;
      ev.stopPropagation();
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(T(w));
      u.lang = "en-GB";
      const v = pick(u.lang);
      if (v) u.voice = v;
      u.rate = 0.92;
      speechSynthesis.speak(u);
    };
    const KS = new Set(KEYI.syn),
      KL = new Set(KEYI.lk),
      KP = new Set(KEYI.ph);
    /* ===== 重点标签（"重"）=====
       单词：看 IMPW 这张表（在 js/data/17-app-tables.js 里，怎么选出来的也写在那里）。
       短语：看短语库、连接词库里本来就标为重点的那些。 */

    // 表里只写了原形（habitat），页面上却会出现变形（habitats）。
    // 这个函数把一个词可能的原形都列出来，例如 studies → [studies, study, studie]；猜错的也没关系，表里没有就不算
    const possibleBases = (word) => {
      const bases = [word];
      if (FORM[word]) bases.push(FORM[word]); // 变形表里有现成答案的，比如 went → go
      if (/ies$/.test(word)) bases.push(word.replace(/ies$/, "y")); // policies → policy
      if (/ied$/.test(word)) bases.push(word.replace(/ied$/, "y")); // justified → justify
      if (/es$/.test(word)) bases.push(word.replace(/es$/, "")); // approaches → approach
      if (/ses$/.test(word)) bases.push(word.replace(/es$/, "is")); // hypotheses → hypothesis
      if (/[^s]s$/.test(word)) bases.push(word.replace(/s$/, "")); // habitats → habitat（ss 结尾的不去，比如 access）
      const ending = word.match(/^(.{2,})(ed|ing)$/); // 过去式和进行时
      if (ending) {
        const stem = ending[1]; // 去掉 ed / ing 剩下的部分
        bases.push(stem, stem + "e"); // adopted → adopt；declining → decline
        if (/([a-z])\1$/.test(stem)) bases.push(stem.slice(0, -1)); // banned → bann → ban
      }
      return bases;
    };

    // 例外：这几个是很简单的词，但去掉词尾后会碰巧变成重点词（amazing → amaze），所以单独排除
    const NOT_IMPORTANT = new Set(["amazing", "amazed", "charming", "shocked", "shocking"]);

    /* 重点短语：短语库 PH 里标为"重点"的（KP）+ 连接词库 LK 里标为"重点"的（KL），存成小写，方便和标签上的文字比对 */
    let IMPP = null;
    const impP = () => {
      if (!IMPP) {
        IMPP = new Set();
        PH.forEach((r, i) => {
          if (KP.has(i)) IMPP.add(String(r[2]).toLowerCase());
        });
        LK.forEach((r, i) => {
          if (KL.has(i)) IMPP.add(String(r[2]).toLowerCase());
        });
      }
      return IMPP;
    }; /* 第一次用到时才建（这时 KP 已经补完 ACL 那批了） */
    // 这个词（或短语）是不是重点？页面上所有"重"标签都问它
    const isImp = (w) => {
      if (!w) return false;
      const text = String(w).toLowerCase().trim();
      if (impP().has(text)) return true; // 重点短语、重点连接词
      if (text.includes(" ")) return false; // 有空格 = 是短语，但不在重点短语表里
      if (NOT_IMPORTANT.has(text)) return false;
      // some：只要有一个可能的原形在表里，就算重点
      return possibleBases(text).some((base) => IMPW.has(base));
    };
    /*ielts-key ACL picks*/ [
      "accept responsibility",
      "achieve a goal",
      "address an issue",
      "adopt an approach",
      "allocate resources",
      "assume responsibility",
      "commit a crime",
      "conduct research",
      "conduct a survey",
      "convey a message",
      "create an impression",
      "deal with an issue",
      "draw a distinction",
      "draw a conclusion",
      "draw attention to",
      "exercise authority",
      "face a dilemma",
      "fulfil an obligation",
      "gain access to",
      "gain insight into",
      "give priority to",
      "give an overview of",
      "impose restrictions",
      "make a contribution",
      "make a distinction",
      "make an assumption",
      "make an impact",
      "meet an objective",
      "meet a requirement",
      "offer an opportunity",
      "place emphasis on",
      "pose a threat to",
      "pose a challenge",
      "promote equality",
      "promote the development of",
      "provide access to",
      "provide evidence",
      "provide an opportunity",
      "raise awareness",
      "raise an issue",
      "raise a question",
      "reach a consensus",
      "reach an agreement",
      "reduce the likelihood",
      "resolve a conflict",
      "take into consideration",
      "take responsibility",
      "take precedence over",
      "increase awareness",
      "cast doubt on",
      "differ significantly",
      "vary considerably",
      "contribute significantly",
      "communicate effectively",
      "respond appropriately",
      "rely heavily on",
      "become aware",
      "become apparent",
      "remain unchanged",
      "prove useful",
      "widely accepted",
      "widely regarded as",
      "generally accepted",
      "commonly referred to as",
      "closely related to",
      "closely linked to",
      "closely associated with",
      "heavily influenced by",
      "strongly correlated with",
      "highly likely",
      "highly unlikely",
      "increasingly important",
      "readily available",
      "freely available",
      "fully aware",
      "largely based on",
      "largely responsible for",
      "primarily responsible for",
      "directly related to",
      "adversely affect",
      "greatly increase",
      "fundamentally different",
      "radically different",
      "relatively stable",
      "deeply rooted",
      "firmly established",
      "strongly suggest",
      "virtually impossible",
      "hardly surprising",
      "heated debate",
      "compelling evidence",
      "ample evidence",
      "anecdotal evidence",
      "mutually exclusive",
      "conventional wisdom",
      "vested interest",
      "informed consent",
      "stark contrast",
      "overwhelming majority",
      "considerable amount of",
      "significant proportion of",
      "growing awareness",
      "adverse effect",
      "profound impact",
      "lifelong learning",
      "disposable income",
      "unintended consequences",
      "driving force",
      "pivotal role",
      "integral part",
      "underlying cause",
    ].forEach((k) => {
      const i = PH.findIndex((r) => String(r[2]).toLowerCase() === k);
      if (i >= 0) KP.add(i);
    });
    const catN = {};
    CATS.forEach((c) => {
      catN[c] =
        c === "全部"
          ? SYN.length
          : c === "重点"
            ? KS.size
            : SYN.filter((r) => (CAT[r[0]] || "通用") === c).length;
    });
    const cat = ref("全部");
    watch([cat, q], () => {
      // 只有人就在同义词页时才滚回顶部；不加这个判断，打开网站恢复标签时会把别的页面也滚上去
      if (view.value === "syn") {
        tip.value = null;
        window.scrollTo({ top: 0 });
      }
    });
    const pgs = ref({ syn: 0, phr: 0, link: 0, irr: 0 });
    /* 各列表当前第几页（从 0 开始）；irr = 不规则动词表 */ const pgOf = (r) =>
      (view.value === "phr" ? pgs.value.phr : pgs.value.link) * 10;
    const listAll = computed(() =>
      SYN.filter(
        (r, ri) =>
          (cat.value === "全部" ||
            (cat.value === "重点" ? KS.has(ri) : (CAT[r[0]] || "通用") === cat.value)) &&
          (!q.value || (r[0] + r[1] + r[2]).toLowerCase().includes(q.value.toLowerCase())),
      ),
    );
    const list = computed(() => listAll.value.slice(pgs.value.syn * 10, pgs.value.syn * 10 + 10));
    const artProg = computed(() => {
      const n = ACATS.map(() => 0);
      ART.forEach((a) => {
        if (a[3] >= 10) n[a[5]]++;
      });
      return { done: n.filter((x) => x >= 8).length };
    });
    const title = computed(() =>
      view.value === "home"
        ? "IELTS"
        : view.value === "syn"
          ? "同义词替换"
          : view.value === "topics"
            ? "文章"
            : view.value === "cat"
              ? ACATS[topicCat.value][0]
              : view.value === "fav"
                ? "收藏本"
                : view.value === "review"
                  ? "复习本"
                  : view.value === "pdet"
                    ? "短语详情"
                    : view.value === "detail"
                      ? "单词详情"
                      : view.value === "link"
                        ? "连接词"
                        : view.value === "phr"
                          ? "短语"
                          : view.value === "tips"
                            ? "考试技巧"
                            : view.value === "tdet" && tcur.value
                              ? tcur.value.t
                              : view.value === "gram"
                                ? "语法与时态"
                                : view.value === "gdet" && gcur.value
                                  ? gcur.value.t
                                  : ART[artIdx.value][0],
    );
    /* ===== 文章拆句（全站统一用这两个函数）=====
       以前直接用正则"遇到 . ! ? 就断句"，句子中间带引号的问句会被切成两半：
         But it does suggest that the question "Should I go to university?" || cannot be answered in general.
       后半截 "cannot be answered…" 被当成单独一句——阅读页断句不对，导出视频时这两半在语音包里也找不到（语音是按整句生成的），
       于是提示"有 2 句没有本机 AI 语音"。
       修法：先照旧切，再检查——如果切出来的下一段是小写字母开头，说明它不是新句子，拼回前一句。
       enSplit(文字)：英文拆句（同一段落内）。
       zhSplit(文章)：中文拆句。中文没有大小写没法判断，所以照抄英文的拼接位置：英文第 i 句被拼回去，中文第 i 句也拼回去
         （前提是拼之前中英句数一样，本来就是一句对一句的）。这篇的中文"“我该不该上大学？”这个问题……"也是同样被切成两半的。 */
    const enSplit = (t) => {
      const out = [];
      (t.match(/[^.!?]+(?:[.!?]+["”’']*|$)/g) || [])
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => {
          if (out.length && /^(?:\*\*|\+\+)?[a-z]/.test(x)) out[out.length - 1] += " " + x;
          else out.push(x);
        });
      return out;
    };
    const zhSplit = (a) => {
      const z = (a[4].replace(/¶/g, "").match(/[^。！？]+(?:[。！？]+[”’」』）)]*|$)/g) || [])
        .map((x) => x.trim())
        .filter(Boolean);
      const join = [];
      a[2].split("¶").forEach((para) =>
        (para.replace(/\*\*|\+\+/g, "").match(/[^.!?]+(?:[.!?]+["”’']*|$)/g) || [])
          .map((x) => x.trim())
          .filter(Boolean)
          .forEach((x, k) => join.push(k > 0 && /^[a-z]/.test(x))),
      );
      if (join.length !== z.length) return z;
      const out = [];
      z.forEach((x, i) => {
        if (join[i] && out.length) out[out.length - 1] += x;
        else out.push(x);
      });
      return out;
    };
    const artBlocks = computed(() => {
      const a = ART[artIdx.value];
      const z = zhSplit(a);
      const out = [];
      a[2].split("¶").forEach((para, pi) => {
        enSplit(para).forEach((s, si) =>
          out.push({
            h: T(autoMark(s))
              .replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>")
              .replace(/\+\+(.+?)\+\+/g, '<mark class="pm">$1</mark>'),
            np: si === 0 && pi > 0,
          }),
        );
      });
      if (out.length !== z.length) return null;
      out.forEach((b, i) => (b.zh = z[i]));
      return out;
    });
    const trHtml = computed(() =>
      artBlocks.value
        .map(
          (b, i) =>
            (i ? (b.np ? "<br><br>" : " ") : "") +
            '<span class="sg">' +
            b.h +
            '<span class="zl">' +
            b.zh +
            "</span></span>",
        )
        .join(""),
    );
    const stHtml = computed(() =>
      artBlocks.value
        ? artBlocks.value
            .map(
              (b, i) =>
                (i ? (b.np ? "<br><br>" : " ") : "") +
                '<span class="st" data-i="' +
                i +
                '">' +
                b.h +
                "</span>",
            )
            .join("")
        : articleHtml.value,
    );
    let lpT = 0,
      lpFired = false,
      lpX = 0,
      lpY = 0;
    const lpCancel = () => clearTimeout(lpT);
    /* FIXZ 这张表在 js/data/17-app-tables.js 里 */
    /* PHZ 这张表在 js/data/17-app-tables.js 里 */
    let IPH = null;
    const sentTxt = (st) => artBlocks.value[+st.dataset.i].h.replace(/<[^>]+>/g, "");
    /* PHADD 这张表在 js/data/17-app-tables.js 里 */
    const buildIPH = () => {
      const m = new Map(),
        ok = (s) => /^[a-z][a-z' -]*[a-z]$/.test(s) && s.includes(" ");
      PH.forEach((r) => {
        const k = String(r[2]).toLowerCase().trim();
        if (ok(k) && !m.has(k)) m.set(k, r[3]);
      });
      LK.forEach((r) => {
        const k = String(r[2]).toLowerCase().trim();
        if (ok(k) && !m.has(k)) m.set(k, r[3]);
      });
      SYN.forEach((g) => {
        (g[0] + " · " + g[1]).split(" · ").forEach((x) => {
          const k = x.toLowerCase().trim();
          if (ok(k) && !m.has(k)) m.set(k, "");
        });
      });
      [
        "that is",
        "make it",
        "much as",
        "the public",
        "kind of",
        "kinds of",
        "go to",
        "live in",
        "taken in",
        "work on",
        "find work",
      ].forEach((k) => m.delete(k));
      Object.keys(PHADD).forEach((k) => {
        if (ok(k) && !m.get(k)) m.set(k, PHADD[k]);
      });
      Object.keys(ACLB).forEach((k) => {
        if (ok(k) && !m.get(k)) m.set(k, ACLB[k]);
      });
      [...m.keys()].forEach((k) => {
        if (k.startsWith("be ") && k !== "be used to" && k.split(" ").length >= 3) {
          const r = k.slice(3);
          if (!m.has(r)) m.set(r, m.get(k));
        }
      });
      const ZX = {
        "put together": "组装；拼凑",
        "middle ground": "折中立场",
        "danger zone": "危险区域",
        "pecking order": "等级次序",
        "variety of life": "生物多样性",
        "tree felling": "砍伐树木",
        "drying out": "变干；干涸",
        "ice cap": "冰盖",
        "plant food": "植物养料",
        "natural benefit": "天然益处",
        "excessive catching": "过度捕捞",
        "land conversion": "土地改造",
        "wearing away": "磨损；侵蚀",
        "formative years": "成长关键期",
        "getting older": "变老",
        "succeed to": "继承",
        "take hold of": "抓住；控制",
        "in future": "今后",
        "until then": "到那时为止",
        "pile up": "堆积",
        "meet the needs of": "满足……的需求",
        "add value to": "给……增值",
        "draw in": "吸引；拉进",
        "means of living": "谋生手段",
        "be apt to": "往往会",
        "be equal to": "等于；能胜任",
        "become popular": "变得流行",
        "become distant": "变得疏远",
        "large selection": "丰富的选择",
        "corresponding to": "与……相对应",
        "poor district": "贫困地区",
        "cost increase": "成本上涨",
        "exclusive control": "独家控制",
        "work experience": "工作经验",
        "way of thinking": "思维方式",
        "leaf through": "翻阅",
        "audience member": "观众",
        "pension age": "退休年龄",
        "job opening": "职位空缺",
        "additional work": "额外的工作",
        "joint effort": "共同努力",
        "place of work": "工作地点",
        "on offer": "供应中；促销",
        "work together": "合作",
        "go away": "离开",
        "shudder at": "对……感到战栗",
        "roll by": "（时间）流逝",
        "drive off": "驱车离开；赶走",
        "roundabout route": "绕远的路线",
        "next to": "紧挨着",
        "knock down": "撞倒；拆除",
        "be striking": "引人注目",
        "sleep through winter": "冬眠",
        "urban centre": "市中心",
        "tower over": "高耸于",
        "profit share": "利润分成",
        "retirement pay": "退休金",
        "displaced person": "流离失所者",
        "next in line": "下一个轮到",
        "natural home": "天然栖息地",
        "run away": "逃跑",
        "take flight": "起飞；逃走",
        "in a foreign country": "在国外",
        "out of the country": "出国；在国外",
        "cause to be": "使成为",
        "confer with": "与……商议",
        "seek advice from": "向……寻求建议",
        "belief system": "信仰体系",
        "conduct oneself": "举止表现",
        "opposite number": "对等的人",
        "figure of speech": "修辞手法",
        "offer up": "献上；提供",
        "major in": "主修",
        "be expert in": "精通",
        "devote oneself to": "致力于",
        "production rate": "生产率",
        "think up": "想出",
        "business owner": "企业主",
        "desire to know": "求知欲",
        "intrude on": "打扰；侵犯",
        "get back": "回来；取回",
        "in a row": "连续",
        "turning down": "拒绝",
        "previous holder": "前任持有者",
        "be associated": "有关联",
        "match up": "相配；吻合",
        "switch on": "打开（电器）",
        "keep back": "保留；隐瞒",
        "rise above": "超越；克服",
        "quick to react": "反应迅速",
        "hard to find": "难以找到",
        "dying out": "逐渐灭绝",
        "double meaning": "双关含义",
        "preventive measure": "预防措施",
        "safety measure": "安全措施",
        "every other": "每隔一个",
        "come together": "聚集；团结",
        "social disapproval": "社会非议",
        "make do": "凑合",
        "rise up": "起身；起义",
        "come next": "接下来",
        "more desirable": "更理想的",
        "more suitable": "更合适的",
        "most favourable": "最有利的",
        "form the basis of": "构成……的基础",
        "of the opinion that": "认为",
        "involved in": "参与；卷入",
        "at the helm": "掌舵；主管",
        "contingent on": "取决于",
        "present at": "出席",
        "liable to": "易于；有……倾向",
        "apt to": "易于；往往",
        "conscious of": "意识到",
        "mindful of": "留意；注意",
        "equal to": "等于；胜任",
        "faced with": "面临",
        "up against": "面对（困难）",
        "expert in": "在……方面的专家",
      };
      m.forEach((v, k) => {
        if (!v && PHZ[k]) m.set(k, PHZ[k]);
        if (!m.get(k) && ZX[k]) m.set(k, ZX[k]);
      });
      m.forEach((v, k) => {
        if (v) return;
        const n = NU[k];
        if (n && n[1]) {
          m.set(k, n[1]);
          return;
        }
        const d = DICT[k];
        if (d) {
          const z = String(d)
            .split("\n")[0]
            .replace(/^[a-z]+\.\s*/i, "")
            .split(/[，；;]/)[0];
          if (z) m.set(k, z);
        }
      });
      return m;
    };
    const IRR = {
      spend: ["spent"],
      know: ["knew", "known"],
      bring: ["brought"],
      build: ["built"],
      hold: ["held"],
      keep: ["kept"],
      lose: ["lost"],
      pay: ["paid"],
      run: ["ran"],
      see: ["saw", "seen"],
      show: ["shown"],
      stand: ["stood"],
      think: ["thought"],
      make: ["made"],
      get: ["got", "gotten"],
      give: ["gave", "given"],
      come: ["came"],
      go: ["went", "gone"],
      fall: ["fell", "fallen"],
      meet: ["met"],
      send: ["sent"],
      tell: ["told"],
      find: ["found"],
      feel: ["felt"],
      leave: ["left"],
      rise: ["rose", "risen"],
      become: ["became"],
      begin: ["began", "begun"],
      grow: ["grew", "grown"],
      choose: ["chose", "chosen"],
      write: ["wrote", "written"],
      teach: ["taught"],
      learn: ["learnt"],
      lead: ["led"],
      take: ["took", "taken"],
      set: ["set"],
      put: ["put"],
      cut: ["cut"],
      lie: ["lay", "lain"],
      break: ["broke", "broken"],
      draw: ["drew", "drawn"],
      drive: ["drove", "driven"],
      win: ["won"],
      hear: ["heard"],
      sell: ["sold"],
      buy: ["bought"],
      seek: ["sought"],
      bear: ["bore", "borne"],
      shake: ["shook"],
      wear: ["wore", "worn"],
      rule: [],
      be: ["am", "is", "are", "was", "were", "been", "being"],
      // ↓ 补充的不规则动词：以前缺了它们，例句里的过去式认不出来，比如 "shot up" 认不出是 shoot up，于是例句下面只剩一个不相干的短语
      have: ["has", "had", "having"],
      do: ["does", "did", "done", "doing"],
      go: ["goes", "went", "gone", "going"],
      shoot: ["shot"],
      lay: ["laid"],
      catch: ["caught"],
      withdraw: ["withdrew", "withdrawn"],
      tear: ["tore", "torn"],
      dig: ["dug"],
      lend: ["lent"],
      bring: ["brought"],
      fight: ["fought"],
      hit: ["hit"],
      let: ["let"],
      shut: ["shut"],
      spread: ["spread"],
      strike: ["struck"],
      swing: ["swung"],
      stick: ["stuck"],
      hang: ["hung"],
      wind: ["wound"],
      light: ["lit"],
      ride: ["rode", "ridden"],
      speak: ["spoke", "spoken"],
      steal: ["stole", "stolen"],
      throw: ["threw", "thrown"],
      blow: ["blew", "blown"],
      fly: ["flew", "flown"],
      forget: ["forgot", "forgotten"],
      hide: ["hid", "hidden"],
      sink: ["sank", "sunk"],
      sit: ["sat"],
      sleep: ["slept"],
      slide: ["slid"],
      deal: ["dealt"],
      mean: ["meant"],
      burn: ["burnt"],
      feed: ["fed"],
      flee: ["fled"],
      undergo: ["underwent", "undergone"],
      undertake: ["undertook", "undertaken"],
      overcome: ["overcame"],
      withstand: ["withstood"],
      understand: ["understood"],
      bend: ["bent"],
      arise: ["arose", "arisen"],
      freeze: ["froze", "frozen"],
      shrink: ["shrank", "shrunk"],
    };
    const phForms = (b) => {
      const o = [b].concat(IRR[b] || []);
      const last = b[b.length - 1];
      if (/[^aeiou]y$/.test(b)) {
        const s = b.slice(0, -1);
        o.push(s + "ies", s + "ied", b + "ing");
      } else if (/(s|x|z|ch|sh)$/.test(b)) o.push(b + "es", b + "ed", b + "ing");
      else if (last === "e") o.push(b + "s", b + "d", b.slice(0, -1) + "ing");
      else {
        o.push(b + "s", b + "ed", b + "ing");
        if (/[^aeiou][aeiou][^aeiouwxy]$/.test(b) && b.length <= 6) o.push(b + last + "ed", b + last + "ing");
      }
      return o;
    };
    const NOINF = new Set(
      "a an the in on at by for with from as of to no so more most far per one two over under it its into among between within without about against during after before than half third quarter few much many some any all each every other such only well even still once not or and but if when while where whether".split(
        " ",
      ),
    );
    const PRX = new Map();
    const NEED = new Map();
    const need = (k) => {
      let n = NEED.get(k);
      if (n === undefined) {
        const ws = k.split(" ").slice(1);
        n = ws
          .reduce((x, y) => (y.length > x.length ? y : x), ws[0] || k)
          .replace(/y$/, "")
          .slice(0, 5);
        NEED.set(k, n);
      }
      return n;
    };
    const nsg = (t) =>
      /ies$/.test(t)
        ? t.slice(0, -3) + "y"
        : /(ss|us|is)$/.test(t)
          ? t
          : /(x|ch|sh|s)es$/.test(t)
            ? t.slice(0, -2)
            : /s$/.test(t)
              ? t.slice(0, -1)
              : t;
    const NP = {
      majority: "of",
      minority: "of",
      range: "of",
      number: "of",
      proportion: "of",
      percentage: "of",
      portion: "of",
      amount: "of",
      degree: "of",
      quantity: "of",
      fraction: "of",
      access: "to",
      contact: "with",
      effect: "on",
      impact: "on",
      investment: "in",
      right: "to",
      evidence: "for",
      cited: "as",
      regarded: "as",
      known: "as",
      described: "as",
      seen: "as",
    };
    const phRx = (k) => {
      let r = PRX.get(k);
      if (r) return r;
      const sp = k.indexOf(" "),
        f = sp < 0 ? k : k.slice(0, sp),
        rest = sp < 0 ? "" : k.slice(sp);
      const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const alts = [...new Set(NOINF.has(f) ? [f] : phForms(f))].map(esc).join("|");
      let core;
      if (ACLN.has(k) && sp >= 0) {
        const ws = rest.slice(1).split(" "),
          l = ws.pop(),
          b = nsg(l);
        const al = [...new Set([b, b + "s", b + "es", /y$/.test(b) ? b.slice(0, -1) + "ies" : b])]
          .map(esc)
          .join("|");
        core =
          "(?:" +
          alts +
          ")" +
          (ws.length ? esc(" " + ws.join(" ")).replace(/ /g, "[ -]") : "") +
          "[ -](?:" +
          al +
          ")";
      } else {
        core = "(?:" + alts + ")" + esc(rest).replace(/ /g, "[ -]");
        // 两个词以上、最后一个词是 4 个字母以上的实词（不是 of/to/in 这类小词）时，允许它带复数词尾：
        //   "solar panel" 也能匹配例句里的 "solar panels"，"aid agency" 也能匹配 "aid agencies"。
        //   小词不放开，免得 "make it" 误匹配成 "make its"；介词开头的固定说法（in dispute、on loan）也不放开，
        //   因为 "in disputes" 是普通搭配，不是 "in dispute（有争议）" 这个短语。
        const lw = rest.slice(rest.lastIndexOf(" ") + 1);
        if (sp >= 0 && !NOINF.has(f) && lw.length >= 4 && !NOINF.has(lw) && /^[a-z]+$/.test(lw))
          core += /[^aeiou]y$/.test(lw) ? "" : "(?:s|es)?";
        if (sp >= 0 && !NOINF.has(f) && /[^aeiou]y$/.test(lw))
          core = core.replace(new RegExp(esc(lw.slice(0, -1)) + "y$"), esc(lw.slice(0, -1)) + "(?:y|ies)");
      }
      let opt = "";
      if (ACLK.has(k) && sp >= 0) {
        const lt = k.slice(k.lastIndexOf(" ") + 1),
          pp = NP[lt] || NP[nsg(lt)];
        if (pp) opt = "(?:[ ]" + pp + ")?";
      }
      r = new RegExp("(^|[^a-z'])(" + core + opt + ")(?![a-z'])");
      PRX.set(k, r);
      return r;
    };
    const scanPhr = (raw, noArt) => {
      if (!IPH) IPH = buildIPH();
      const low = raw.toLowerCase().replace(/’/g, "'"),
        found = new Map();
      const test = (k, zh) => {
        if (found.has(k)) return;
        if (low.indexOf(need(k)) < 0) return;
        const m = phRx(k).exec(low);
        if (m) found.set(k, [zh, m.index + m[1].length, m[2].length]);
      };
      if (!noArt) (ART[artIdx.value][6] || []).forEach((x) => test(x[0].toLowerCase(), x[1]));
      IPH.forEach((zh, k) => test(k, zh));
      const keys = [...found.keys()].filter((k) => !found.has(k) || true);
      const cand = keys
        .filter((k) => !keys.some((o) => o !== k && o.includes(k)))
        .map((k) => [raw.substr(found.get(k)[1], found.get(k)[2]), found.get(k)[0], found.get(k)[1], k]);
      const sel = [];
      cand
        .slice()
        .sort((x, y) => y[0].length - x[0].length || x[2] - y[2])
        .forEach((c) => {
          if (!sel.some((s) => c[2] < s[2] + s[0].length && c[2] + c[0].length > s[2])) sel.push(c);
        });
      return sel.sort((x, y) => x[2] - y[2]);
    };
    const scanWords = (raw) => {
      const out = [];
      const re = /[A-Za-z][A-Za-z'’-]*/g;
      let m;
      while ((m = re.exec(raw))) {
        const t = m[0],
          lw = t.toLowerCase().replace(/’/g, "'");
        const r = lookup(lw);
        const base = r ? r[0] : FORM[lw] || lw;
        const d = DET[base] || DET[lw];
        if (!d) continue;
        const a = d.split(",");
        if (!(a[3] || "").includes("i") || +a[0] <= 600) continue;
        out.push([t, base, m.index, r]);
      }
      return out;
    };
    const autoMark = (s0) => {
      const raw = s0.replace(/\*\*|\+\+/g, "");
      const rs = [];
      scanPhr(raw).forEach((x) => rs.push([x[2], x[2] + x[0].length, "++"]));
      scanWords(raw).forEach((x) => {
        if (!rs.some((r) => x[2] < r[1] && x[2] + x[0].length > r[0]))
          rs.push([x[2], x[2] + x[0].length, "**"]);
      });
      rs.sort((x, y) => x[0] - y[0]);
      let out = "",
        pos = 0;
      rs.forEach(([x, y, k]) => {
        if (x < pos) return;
        out += raw.slice(pos, x) + k + raw.slice(x, y) + k;
        pos = y;
      });
      return out + raw.slice(pos);
    };
    const sentPhr = (st) => scanPhr(sentTxt(st)).map((x) => [x[0], x[1], x[3]]); // [短语原文, 中文, 标准写法]；标准写法用来收藏，和详情页一致
    const sentKw = (st) => {
      const seen = new Set(),
        out = [];
      st.querySelectorAll(".wd").forEach((el) => {
        if (el.closest("mark.pm")) return;
        const t = el.dataset.w,
          lw = t.toLowerCase().replace(/’/g, "'");
        const r = lookup(lw);
        const base = r ? r[0] : FORM[lw] || lw;
        const d = DET[base] || DET[lw];
        if (!d) return;
        const a = d.split(",");
        if (!(a[3] || "").includes("i") || +a[0] <= 600) return;
        if (seen.has(base)) return;
        seen.add(base);
        let l0 = r ? r[1] : null;
        try {
          if (r && r[2] && r[2].length > 1) {
            const L = ctxLines(lw, r[2], ctxPos(el));
            if (L && L[0]) l0 = L[0];
          }
        } catch (e) {}
        let ps = l0 ? l0[0] : "",
          zh = l0 ? l0[1].split("，")[0] : "";
        const fx = FIXZ[base + "|" + ps + "|" + zh];
        if (fx) {
          ps = fx[0];
          zh = fx[1];
        }
        out.push([t, ps, zh, base]);
      });
      return out;
    };
    window.__ielts.sentKw = sentKw;
    // ===== 文章里"长按单词 → 句子展开"那一块的收藏按钮 =====
    // 这一块的标签是 showSent 用 document.createElement 手工造出来的，不在 Vue 模板里，
    // 所以不能写 v-if / @click，只能自己造按钮、自己绑点击、自己同步"已收藏"的外观。
    // key：要收藏的文字（单词用 wk() 还原后的原形，短语用 phrKey() 的标准写法）
    const FAV_SVG =
      '<svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.4L5.5 21V4.5a1 1 0 0 1 1-1z"/></svg>';
    const mkFav = (key) => {
      if (!favOn || !key) return null; // 没开收藏功能 / 没有文字就不造
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fvmark" + (isFav(kindOf(key), key) ? " on" : ""); // 已收藏的直接显示成实心
      b.dataset.fk = key; // 把文字记在按钮上，后面同步外观时要用
      b.title = "收藏";
      b.setAttribute("aria-label", "收藏");
      b.innerHTML = FAV_SVG;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleFav(kindOf(key), key);
      }); // 点击 = 收藏 / 取消收藏；stopPropagation 避免触发“点单词发音”
      b.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // 避免触发文章的“长按”计时
      return b;
    };
    const showSent = (w, P) => {
      const st = w.closest(".st");
      if (!st || !artBlocks.value) return;
      P.querySelectorAll(".st.sel").forEach((x) => {
        x.classList.remove("sel");
        x.querySelectorAll(".zi,.play,.sp").forEach((n) => n.remove());
      });
      st.classList.add("sel");
      const z = document.createElement("span");
      z.className = "zi";
      z.textContent = artBlocks.value[+st.dataset.i].zh;
      st.appendChild(z);
      const seen = new Set(),
        pcs = [];
      sentPhr(st).forEach((x) => pcs.push(x));
      if (pcs.length) {
        const box = document.createElement("span");
        box.className = "chips sp";
        pcs.forEach(([t, zh, canon]) => {
          const c = document.createElement("span");
          c.className = "chip pchip";
          c.textContent = t;
          if (zh) {
            const i = document.createElement("i");
            i.className = "ip";
            i.textContent = zh;
            c.appendChild(i);
          }
          {
            const fb = mkFav(phrKey(canon || t));
            if (fb) c.appendChild(fb);
          }
          /* 短语标签右边加收藏按钮 */ c.addEventListener("click", (ev) => {
            ev.stopPropagation();
            speakWord(t);
          });
          c.addEventListener("pointerdown", (ev) => ev.stopPropagation());
          box.appendChild(c);
        });
        st.appendChild(box);
      }
      {
        const seenK = new Set(),
          kws = [];
        sentKw(st).forEach((x) => kws.push(x));
        if (kws.length) {
          const box2 = document.createElement("span");
          box2.className = "chips sp kwb";
          kws.forEach(([t, ps, zh, base]) => {
            const c = document.createElement("span");
            c.className = "chip";
            c.textContent = t;
            if (ps) {
              const i1 = document.createElement("i");
              i1.className = "ps";
              i1.textContent = ps;
              c.appendChild(i1);
            }
            if (zh) {
              const i = document.createElement("i");
              i.className = "ip";
              i.textContent = zh;
              c.appendChild(i);
            }
            {
              const db = document.createElement("button");
              db.type = "button";
              db.className = "dbtn";
              db.textContent = "详情 ›";
              db.addEventListener("click", (ev) => {
                ev.stopPropagation();
                openDetail(base);
              });
              db.addEventListener("pointerdown", (ev) => ev.stopPropagation());
              c.appendChild(db);
            }
            {
              const fb = mkFav(wk(base));
              if (fb) c.appendChild(fb);
            }
            /* 单词标签：详情按钮后面加收藏按钮 */ c.addEventListener("click", (ev) => {
              ev.stopPropagation();
              speakWord(t);
            });
            c.addEventListener("pointerdown", (ev) => ev.stopPropagation());
            box2.appendChild(c);
          });
          st.appendChild(box2);
        }
      }
      const txt = artBlocks.value[+st.dataset.i].h.replace(/<[^>]+>/g, "");
      const bt = document.createElement("button");
      bt.className = "play";
      bt.type = "button";
      bt.dataset.t = txt;
      bt.title = "朗读这句";
      bt.textContent = "▶";
      bt.addEventListener("click", (ev) => {
        ev.stopPropagation();
        sayText(txt, ev);
      });
      bt.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      st.appendChild(bt);
      tip.value = null;
    };
    const EQ = '<span class="eq"><i></i><i></i><i></i></span>';
    watch(playing, (v) => {
      document.querySelectorAll(".st .play").forEach((b) => {
        const on = v === b.dataset.t;
        b.classList.toggle("on", on);
        b.innerHTML = on ? EQ : "▶";
      });
    });
    const artDown = (e) => {
      const w = e.target.closest(".wd");
      if (!w) return;
      lpFired = false;
      lpX = e.clientX;
      lpY = e.clientY;
      const P = e.currentTarget;
      clearTimeout(lpT);
      lpT = setTimeout(() => {
        lpFired = true;
        showSent(w, P);
      }, 450);
    };
    const artMove = (e) => {
      if (Math.abs(e.clientX - lpX) > 8 || Math.abs(e.clientY - lpY) > 8) lpCancel();
    };
    const artClick = (e) => {
      if (lpFired) return;
      clickSay(e);
    };
    const artDbl = (e) => {
      lpCancel();
      showTip(e, "art");
    };
    document.addEventListener(
      "pointerdown",
      () => {
        lpFired = false;
      },
      true,
    );
    let lastClk = { k: null, t: 0 };
    document.addEventListener(
      "click",
      (ev) => {
        if (!ev.isTrusted || !ev.target.closest) return;
        const k = ev.target.closest(".wd");
        if (!k) {
          lastClk = { k: null, t: 0 };
          return;
        }
        const now = Date.now();
        if (lastClk.k === k && now - lastClk.t < 380) {
          lastClk = { k: null, t: 0 };
          ev.stopPropagation();
          ev.preventDefault();
          k.dispatchEvent(
            new MouseEvent("dblclick", {
              bubbles: true,
              cancelable: true,
              clientX: ev.clientX,
              clientY: ev.clientY,
              view: window,
            }),
          );
          return;
        }
        lastClk = { k, t: now };
      },
      true,
    );
    document.addEventListener(
      "dblclick",
      (ev) => {
        if (ev.isTrusted) {
          ev.stopImmediatePropagation();
          ev.stopPropagation();
        }
      },
      true,
    );
    document.addEventListener("click", (ev) => {
      if (lpFired) return;
      if (ev.target.closest && !ev.target.closest(".tip")) {
        clearTimeout(tipT);
        tip.value = null;
      }
      if (
        ev.target.closest &&
        (ev.target.closest(".wd") || ev.target.closest(".st.sel") || ev.target.closest(".tip"))
      )
        return;
      document.querySelectorAll(".st.sel").forEach((x) => {
        x.classList.remove("sel");
        x.querySelectorAll(".zi,.play,.sp").forEach((n) => n.remove());
      });
    });
    const articleHtml = computed(() =>
      T(ART[artIdx.value][2])
        .replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>")
        .replace(/\+\+(.+?)\+\+/g, '<mark class="pm">$1</mark>')
        .replace(/¶/g, "<br><br>"),
    );
    // 进"收藏本 / 复习本"之前，人在哪个页面、滚到了哪里；返回时用它回到原处
    let favFrom = null;
    // 这个页面是不是两个本子之一
    const isBook = (name) => name === "fav" || name === "review";
    const go = (v) => {
      // 从别的页面进本子才记；在两个本子之间来回切换时不记，不然点返回会在两个本子之间打转
      if (isBook(v) && !isBook(view.value)) favFrom = { view: view.value, y: window.scrollY };
      view.value = v;
      if (!isBook(v)) q.value = "";
      if (v === "gram") {
        gpart.value = "";
        gfq.value = -1;
      }
    };
    const topicCat = ref(0),
      showTr = ref(false);
    const sq = ref("");
    const sugs = computed(() => {
      const t = sq.value.trim().toLowerCase();
      if (!t) return [];
      let out = [];
      if (/[\u4e00-\u9fff]/.test(t)) {
        for (const k in DICT) {
          if (!/^[a-z][a-z -]*$/.test(k)) continue;
          const m = DICT[k].split("\n")[0];
          if (m.includes(t)) {
            out.push(k);
            if (out.length > 400) break;
          }
        }
        out = out
          .filter((k) => NU[k])
          .concat(out)
          .filter((k, i, a) => a.indexOf(k) === i)
          .slice(0, 8);
      } else {
        if (!DKEYS) DKEYS = Object.keys(DICT).filter((k) => /^[a-z]+$/.test(k));
        const ex = DICT[t] || FORM[t] ? [FORM[t] && !DICT[t] ? FORM[t] : t] : [];
        const pre = [];
        for (const k of DKEYS) {
          if (k.length >= t.length && k.startsWith(t) && k !== t) pre.push(k);
        }
        pre.sort((a, b) => (NU[b] ? 1 : 0) - (NU[a] ? 1 : 0) || a.length - b.length || (a < b ? -1 : 1));
        out = ex.concat(pre).slice(0, 8);
      }
      return out.map((w) => {
        const r = lookup(w);
        return { w, pos: r ? r[1][0] : "", zh: r ? r[1][1] : "" };
      });
    });
    const pickS = (w) => {
      sq.value = "";
      openDetail(w);
    };
    const artPairs = computed(() => {
      const a = ART[artIdx.value];
      const e = enSplit(a[2].replace(/\*\*|\+\+/g, "").replace(/¶/g, " "));
      const z = zhSplit(a);
      if (e.length === z.length) return e.map((x, i) => [x, z[i]]);
      return [["", a[4].replace(/¶/g, " ")]];
    });
    const openCat = (ci) => {
      topicCat.value = ci;
      view.value = "cat";
      window.scrollTo({ top: 0 });
    };
    /* ===== 导出视频：把文章每句的本机 AI 语音拼成一条音轨，配黑底字幕，在浏览器里直接编码成 mp4 ===== */
    // 原理：①从 IndexedDB 取出每句的 mp3 → ②解码成「声音采样点」(一长串小数，每秒 44100 个) → ③按时间线拼进一个大数组
    //       ④用 canvas 画字幕画面 → ⑤VideoEncoder / AudioEncoder 压缩 → ⑥mp4-muxer 把两条流装进 mp4 文件 → ⑦下载
    const expBusy = ref(false),
      expMsg = ref(""),
      expStop = ref(false);
    /* 配好画面的文章视频：视频文件放在网站同一目录的 videos/ 下，按文章标题对应；没有视频的文章不显示"观看视频" */
    const ART_VIDEO = {
      "Rethinking How We Measure Learning": "videos/rethinking-how-we-measure-learning.mp4",
    };
    const artVideo = computed(() => ART_VIDEO[ART[artIdx.value][0]] || "");
    const vidOpen = ref(false);
    watch(artIdx, () => {
      vidOpen.value = false;
    });
    const expLoadLib = () =>
      new Promise((res, rej) => {
        if (window.Mp4Muxer) return res();
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.js";
        s.onload = () => (window.Mp4Muxer ? res() : rej(new Error("lib")));
        s.onerror = () => rej(new Error("lib"));
        document.head.appendChild(s);
      });
    // 画字幕用：按宽度折行（英文按单词，中文按字）
    const expWrap = (ctx, text, maxW) => {
      const tk = text.match(/[　-〿一-鿿＀-￯]|[^\s　-〿一-鿿＀-￯]+\s*|\s+/g) || [];
      const lines = [];
      let cur = "";
      for (const w of tk) {
        if (cur && ctx.measureText((cur + w).trimEnd()).width > maxW) {
          lines.push(cur.trimEnd());
          cur = w.trimStart();
        } else cur += w;
      }
      if (cur.trim()) lines.push(cur.trimEnd());
      return lines;
    };
    // 把第 idx 篇拆成句子：英文来自原文，中文来自译文（句数对不上就只放英文）
    const expSplit = (idx) => {
      const a = ART[idx];
      const zs = zhSplit(a);
      const sents = [];
      a[2].split("¶").forEach((para) => {
        enSplit(para.replace(/\*\*|\+\+/g, "")).forEach((s, si, arr) => {
          sents.push({ en: s, endPara: si === arr.length - 1 });
        });
      });
      sents.forEach((s, i) => {
        s.zh = zs.length === sents.length ? zs[i] : "";
      });
      return sents;
    };
    const expSave = (blob, name) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    };
    const expFile = (s) =>
      s
        .replace(/[\\/:*?"<>|]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    // 做一篇：返回 { blob, miss }；askMiss=true 时缺语音会先问一声，用户取消就返回 null
    const buildVideo = async (idx, say, askMiss) => {
      const title = ART[idx][0],
        sents = expSplit(idx);
      if (!sents.length) return null;
      await expLoadLib();
      const SR = 44100,
        AUDB_ = window.__AUDB || "https://audio.goenkon.com/";
      const dec = new OfflineAudioContext(1, 1, SR);
      // ② 逐句取语音并解码；没有本机语音的句子留一段静音（浏览器自带朗读无法录进文件）
      let miss = 0;
      for (let i = 0; i < sents.length; i++) {
        const s = sents[i];
        s.pcm = null;
        try {
          const id = window.__clipUrl(s.en).slice(AUDB_.length, -4);
          const ab = window.__idbGet ? await window.__idbGet(id) : null;
          if (ab) {
            const buf = await dec.decodeAudioData(ab.slice(0));
            s.pcm = buf.getChannelData(0);
          } // 取第一声道，单声道足够
        } catch (e) {
          s.pcm = null;
        }
        if (!s.pcm) {
          miss++;
          s.pcm = new Float32Array(Math.round(SR * Math.max(1.5, s.en.split(/\s+/).length * 0.4)));
        }
        say("读取语音 " + (i + 1) + "/" + sents.length);
        if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0));
      }
      if (
        miss &&
        askMiss &&
        !confirm(
          "有 " +
            miss +
            " 句没有本机 AI 语音（语音包没下载全），这些句子在视频里只有字幕、没有声音。继续导出吗？",
        )
      )
        return null;
      // ③ 排时间线：每句后停 0.6 秒，段落结束停 1.4 秒；片头 1 秒、片尾 1 秒
      let t = 1.0;
      sents.forEach((s) => {
        s.t0 = t;
        s.dur = s.pcm.length / SR;
        t += s.dur + (s.endPara ? 1.4 : 0.6);
      });
      const total = t + 0.4;
      const mix = new Float32Array(Math.ceil(total * SR));
      sents.forEach((s) => {
        mix.set(s.pcm, Math.round(s.t0 * SR));
        s.pcm = null;
      }); // 把每句的采样点放到它的起始位置
      // ④ 选编码：优先 H.264 + AAC（所有播放器通用），不支持就退到 VP9 + Opus
      const W = 1280,
        H = 720,
        FPS = 10;
      let vc = null,
        ac_ = null;
      for (const c of [
        ["avc1.4d0020", "avc"],
        ["avc1.42001f", "avc"],
        ["vp09.00.10.08", "vp9"],
      ]) {
        try {
          if (
            (
              await VideoEncoder.isConfigSupported({
                codec: c[0],
                width: W,
                height: H,
                bitrate: 600000,
                framerate: FPS,
              })
            ).supported
          ) {
            vc = c;
            break;
          }
        } catch (e) {}
      }
      for (const c of [
        ["mp4a.40.2", "aac"],
        ["opus", "opus"],
      ]) {
        try {
          if (
            (
              await AudioEncoder.isConfigSupported({
                codec: c[0],
                sampleRate: SR,
                numberOfChannels: 1,
                bitrate: 96000,
              })
            ).supported
          ) {
            ac_ = c;
            break;
          }
        } catch (e) {}
      }
      if (!vc || !ac_) throw new Error("codec");
      const muxer = new Mp4Muxer.Muxer({
        target: new Mp4Muxer.ArrayBufferTarget(),
        video: { codec: vc[1], width: W, height: H, frameRate: FPS },
        audio: { codec: ac_[1], numberOfChannels: 1, sampleRate: SR },
        fastStart: "in-memory",
      });
      let encErr = null;
      const ve = new VideoEncoder({
        output: (c, m) => muxer.addVideoChunk(c, m),
        error: (e) => {
          encErr = e;
        },
      });
      ve.configure({ codec: vc[0], width: W, height: H, bitrate: 600000, framerate: FPS });
      const ae = new AudioEncoder({
        output: (c, m) => muxer.addAudioChunk(c, m),
        error: (e) => {
          encErr = e;
        },
      });
      ae.configure({ codec: ac_[0], sampleRate: SR, numberOfChannels: 1, bitrate: 96000 });
      // ⑤ 音轨：每次交给编码器 1 秒
      for (let o = 0; o < mix.length; o += SR) {
        const part = mix.subarray(o, Math.min(o + SR, mix.length));
        const ad = new AudioData({
          format: "f32-planar",
          sampleRate: SR,
          numberOfFrames: part.length,
          numberOfChannels: 1,
          timestamp: Math.round((o / SR) * 1e6),
          data: part,
        });
        ae.encode(ad);
        ad.close();
        if (encErr) throw encErr;
      }
      // ⑥ 画面：黑底；标题在上，当前句英文（白）+ 中文（灰）居中
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const g = cv.getContext("2d");
      const FF = '-apple-system,"PingFang SC","Hiragino Sans","Microsoft YaHei",sans-serif';
      const nFrames = Math.ceil(total * FPS);
      let si = -1;
      for (let f = 0; f < nFrames; f++) {
        const ts = f / FPS;
        while (si + 1 < sents.length && sents[si + 1].t0 <= ts) si++; // 当前该显示第几句（片头时 si=-1）
        const cur = si >= 0 && ts < sents[si].t0 + sents[si].dur + 0.5 ? sents[si] : null;
        g.fillStyle = "#000";
        g.fillRect(0, 0, W, H);
        g.textAlign = "center";
        g.textBaseline = "alphabetic";
        g.fillStyle = "#6e6e73";
        g.font = "600 26px " + FF;
        g.fillText(title, W / 2, 70);
        if (cur) {
          g.font = "600 46px " + FF;
          const el = expWrap(g, cur.en, W - 200);
          g.font = "400 32px " + FF;
          const zl = expWrap(g, cur.zh, W - 240);
          const hh = el.length * 62 + (zl.length ? 20 + zl.length * 46 : 0);
          let y = (H - hh) / 2 + 46;
          g.fillStyle = "#fff";
          g.font = "600 46px " + FF;
          el.forEach((l) => {
            g.fillText(l, W / 2, y);
            y += 62;
          });
          y += zl.length ? 10 : 0;
          g.fillStyle = "#a1a1a6";
          g.font = "400 32px " + FF;
          zl.forEach((l) => {
            g.fillText(l, W / 2, y);
            y += 46;
          });
        }
        g.fillStyle = "#2c2c2e";
        g.fillRect(0, H - 6, W, 6);
        g.fillStyle = "#0a84ff";
        g.fillRect(0, H - 6, (W * ts) / total, 6); // 底部进度条
        const vf = new VideoFrame(cv, { timestamp: Math.round(ts * 1e6), duration: Math.round(1e6 / FPS) });
        ve.encode(vf, { keyFrame: f % (FPS * 5) === 0 });
        vf.close();
        if (encErr) throw encErr;
        if (f % 20 === 19) {
          say("生成视频 " + Math.round((f / nFrames) * 100) + "%");
          await new Promise((r) => setTimeout(r, 0));
          while (ve.encodeQueueSize > 30) await new Promise((r) => setTimeout(r, 10));
        }
      }
      say("正在封装 mp4…");
      await ve.flush();
      await ae.flush();
      ve.close();
      ae.close();
      muxer.finalize();
      return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), miss };
    };
    const expErr = (e) =>
      e && e.message === "lib"
        ? "导出组件加载失败，请联网后重试。"
        : e && e.message === "codec"
          ? "这个浏览器没有可用的视频编码器。"
          : "导出失败：" + ((e && e.message) || e);
    // 导出当前这一篇
    const exportVideo = async () => {
      if (expBusy.value) return;
      if (!window.VideoEncoder || !window.AudioEncoder) {
        expMsg.value = "当前浏览器不支持导出（需要较新的 Chrome、Edge 或 Safari）。";
        return;
      }
      /* 点"导出"的这一刻，就把"导出哪一篇"和"文件名"一起定下来存进局部变量 idx / name。
         以前文件名是视频做完后才用 artIdx.value（当前打开的文章）去取的：导出要几十秒，这期间如果你切到了另一篇，
         artIdx 已经变成新文章，结果"旧文章的视频"被存成了"新文章的名字"。现在全程只用 idx / name，中途切换文章不会影响。 */
      const idx = artIdx.value,
        name = expFile(ART[idx][0]) + ".mp4";
      expBusy.value = true;
      expMsg.value = "正在读取本机语音…";
      try {
        const r = await buildVideo(
          idx,
          (m) => {
            expMsg.value = m;
          },
          true,
        );
        if (!r) {
          expMsg.value = "";
        } else {
          expSave(r.blob, name);
          expMsg.value =
            "已导出 " +
            (r.blob.size / 1048576).toFixed(1) +
            " MB" +
            (r.miss ? "（" + r.miss + " 句无语音）" : "");
        }
      } catch (e) {
        expMsg.value = expErr(e);
      }
      expBusy.value = false;
    };
    /* ===== 整个模块一次导出：每篇做成一个 mp4，最后打成一个 zip（zip 用"仅存储"方式，不压缩，视频本来就压过了） ===== */
    const crcT = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    const crc32 = (u8) => {
      let c = 0xffffffff;
      for (let i = 0; i < u8.length; i++) c = crcT[(c ^ u8[i]) & 255] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const makeZip = async (files) => {
      // files: [{ name, blob }]；zip 结构 = 每个文件的「本地头 + 内容」+ 末尾「中央目录」+「结束记录」
      const parts = [],
        central = [],
        enc = new TextEncoder();
      let off = 0;
      for (const f of files) {
        const data = new Uint8Array(await f.blob.arrayBuffer()),
          nm = enc.encode(f.name),
          crc = crc32(data),
          sz = data.length;
        const h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true);
        h.setUint16(4, 20, true);
        h.setUint16(6, 0x0800, true);
        h.setUint16(12, 0x21, true); // 0x0800 = 文件名是 UTF-8
        h.setUint32(14, crc, true);
        h.setUint32(18, sz, true);
        h.setUint32(22, sz, true);
        h.setUint16(26, nm.length, true);
        parts.push(h.buffer, nm, data);
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true);
        c.setUint16(4, 20, true);
        c.setUint16(6, 20, true);
        c.setUint16(8, 0x0800, true);
        c.setUint16(14, 0x21, true);
        c.setUint32(16, crc, true);
        c.setUint32(20, sz, true);
        c.setUint32(24, sz, true);
        c.setUint16(28, nm.length, true);
        c.setUint32(42, off, true);
        central.push(c.buffer, nm);
        off += 30 + nm.length + sz;
      }
      const csz = central.reduce((a, b) => a + b.byteLength, 0);
      const e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true);
      e.setUint16(8, files.length, true);
      e.setUint16(10, files.length, true);
      e.setUint32(12, csz, true);
      e.setUint32(16, off, true);
      return new Blob([...parts, ...central, e.buffer], { type: "application/zip" });
    };
    const exportCat = async () => {
      if (expBusy.value) return;
      if (!window.VideoEncoder || !window.AudioEncoder) {
        expMsg.value = "当前浏览器不支持导出（需要较新的 Chrome、Edge 或 Safari）。";
        return;
      }
      const list = catArts.value.slice(),
        catName = ACATS[topicCat.value][0];
      if (!list.length) return;
      expBusy.value = true;
      expStop.value = false;
      const files = [];
      let missArts = 0;
      try {
        for (let k = 0; k < list.length; k++) {
          if (expStop.value) break;
          const idx = list[k].idx,
            head = "（" + (k + 1) + "/" + list.length + "）" + ART[idx][0] + "：";
          const r = await buildVideo(
            idx,
            (m) => {
              expMsg.value = head + m;
            },
            false,
          );
          if (r) {
            files.push({
              name: String(k + 1).padStart(2, "0") + " " + expFile(ART[idx][0]) + ".mp4",
              blob: r.blob,
            });
            if (r.miss) missArts++;
          }
        }
        if (files.length) {
          expMsg.value = "正在打包 " + files.length + " 个视频…";
          const z = await makeZip(files);
          expSave(z, expFile(ACATS[topicCat.value][1]) + "-videos.zip"); // 文件名用英文，避免个别浏览器丢掉中文名
          expMsg.value =
            (expStop.value ? "已停止，已打包前 " : "已导出 ") +
            files.length +
            " 篇，共 " +
            (z.size / 1048576).toFixed(0) +
            " MB" +
            (missArts ? "；其中 " + missArts + " 篇有句子缺语音（静音）" : "");
        } else expMsg.value = "已停止";
      } catch (e) {
        expMsg.value = expErr(e);
      }
      expBusy.value = false;
    };
    const openArt = (i) => {
      artIdx.value = i;
      topicCat.value = ART[i][5];
      view.value = "art";
    };
    const catArts = computed(() =>
      ART.map((item, idx) => ({ item, idx }))
        .filter((x) => x.item[5] === topicCat.value)
        .sort((a, b) => a.item[3] - b.item[3]),
    );
    const prevArt = computed(() => {
      const L = catArts.value,
        k = L.findIndex((x) => x.idx === artIdx.value);
      return k > 0 ? L[k - 1] : null;
    });
    const nextArt = computed(() => {
      const L = catArts.value,
        k = L.findIndex((x) => x.idx === artIdx.value);
      return k >= 0 && k < L.length - 1 ? L[k + 1] : null;
    });
    const bandOf = (lv) =>
      lv >= 10
        ? "约 Band 7.5–9"
        : lv <= 2
          ? "约 Band 5"
          : lv <= 4
            ? "约 Band 5.5–6"
            : lv <= 6
              ? "约 Band 6–6.5"
              : lv <= 8
                ? "约 Band 6.5–7.5"
                : "约 Band 7.5–8+";
    const wordCount = (t) =>
      t
        .replace(/\*\*|\+\+|¶/g, " ")
        .trim()
        .split(/\s+/).length;
    const artPhrases = computed(() => (ART[artIdx.value][6] || []).map((x) => ({ p: x[0], zh: x[1] })));
    const exMemo = new Map(),
      EXE = { p: [], k: [] };
    const exCh = (s0) => {
      const s = T(String(s0 || "").replace(/\*\*|\+\+/g, ""));
      if (!s) return EXE;
      let o = exMemo.get(s);
      if (o) return o;
      const P = scanPhr(s, true),
        K = [],
        seen = new Set(),
        cnt = {},
        re = /[A-Za-z][A-Za-z'’-]*/g;
      let m;
      while ((m = re.exec(s))) {
        const t = m[0],
          lw = t.toLowerCase().replace(/’/g, "'");
        const nth = (cnt[lw] = cnt[lw] === undefined ? 0 : cnt[lw] + 1);
        if (P.some((q) => m.index < q[2] + q[0].length && m.index + t.length > q[2])) continue;
        const r = lookup(lw);
        const base = r ? r[0] : FORM[lw] || lw;
        const d = DET[base] || DET[lw];
        if (!d) continue;
        const a = d.split(",");
        if (!(a[3] || "").includes("i") || +a[0] <= 600) continue;
        if (seen.has(base)) continue;
        seen.add(base);
        let l0 = r ? r[1] : null;
        try {
          if (r && r[2] && r[2].length > 1) {
            const L = ctxLines(lw, r[2], ctxPosT(s, lw, nth));
            if (L && L[0]) l0 = L[0];
          }
        } catch (e) {}
        let ps = l0 ? l0[0] : "",
          zh = l0 ? l0[1].split("，")[0] : "";
        const fx = FIXZ[base + "|" + ps + "|" + zh];
        if (fx) {
          ps = fx[0];
          zh = fx[1];
        }
        K.push([t, ps, zh, base]);
      }
      const low1 = (t, at) =>
        at === 0 && /^[A-Z](?:[a-z]|\s)/.test(t) && !/^I(?:\b|')/.test(t)
          ? t[0].toLowerCase() + t.slice(1)
          : t; // 只改句首那个大写字母，专有名词不在句首就不受影响
      /* 时态备注：例句里的短语如果是过去式/过去分词（比如 "shot up"），在中文翻译后面加括号说明它是哪个短语的什么形式，
         例：shot up 猛涨，迅速上升（shoot up 的过去式）。
         判断方法：拿例句里的第一个词（shot）和词库标准写法的第一个词（shoot）比——
           · 在不规则动词表 IRR 里：IRR.shoot = ["shot"]，第 1 个是过去式，第 2 个（如果和第 1 个不同）是过去分词，比如 take → took / taken；
             只有一个形式的（shot、laid、caught）过去式和过去分词同形，统一标"过去式"；
           · 不在表里的规则动词：原形 + ed / d（call → called、rise 不算，rise 在表里），就是过去式；
           · has / goes / taking 这类第三人称、-ing 形式不加备注（不是过去时，看得懂）。 */
      const tense = (raw, key, at, zh) => {
        const r = raw.toLowerCase().split(/[ -]/)[0],
          b = key.split(" ")[0];
        if (r === b || b === "be") return "";
        // 词库里中文是名词意思的（"…的上升""对…的担忧"），说明这个短语本来是名词用法，例句里变成动词形式时不硬标，免得"concerned about 是 concern about 的过去式"这种错误备注
        if (/^(…|对…)的/.test(zh || "")) return "";
        // have / do / go 的特殊形式：has、does、goes、having 这些不是过去时，不标
        if (/^(has|does|goes|having|doing|going)$/.test(r)) return "";
        let k = "";
        if (/^(had|did|went)$/.test(r)) k = "过去式";
        else if (/^(done|gone)$/.test(r)) k = "过去分词";
        else {
          const ir = IRR[b];
          if (ir && ir.length) {
            if (r === ir[0]) k = "过去式";
            else if (ir[1] && r === ir[1]) k = "过去分词";
          } else if (
            r === b + "ed" ||
            r === b + "d" ||
            r === b + b.slice(-1) + "ed" ||
            (/[^aeiou]y$/.test(b) && r === b.slice(0, -1) + "ied")
          )
            k = "过去式";
        }
        if (!k) return "";
        // 看前面一个词：前面是 be 动词（is / was / been…）就是被动语态，前面是 have / has / had 就是完成时——这两种情况下这个形式都是"过去分词"，不是过去式
        //   例："is tailored to" → tailor to 的过去分词；"has fallen short of" → fall short of 的过去分词
        const prev = (s.slice(0, at).match(/([A-Za-z']+)\s*$/) || [])[1];
        if (
          prev &&
          /^(am|is|are|was|were|be|been|being|get|gets|got|getting|has|have|had|having|'s|'re|'ve)$/i.test(
            prev,
          )
        )
          k = "过去分词";
        return k;
      };
      /* 标签上主要显示词库里的原形（shoot up），例句里的变形写法放到中文后面的括号里：
         shoot up 猛涨，迅速上升（例句里：shot up，过去分词）
         这样标签文字 = 语音包里的写法，点它一定是 AI 语音；同时还能看到例句里实际用的是哪个形式。
         只是大小写或连字符不同（The cost of living / long-term）不算变形，不加括号。 */
      const nrm = (t) =>
        String(t)
          .toLowerCase()
          .replace(/[-\s]+/g, " ")
          .trim();
      o = {
        p: P.map((x) => {
          const t = tense(x[0], x[3], x[2], x[1]);
          const shown = low1(x[0], x[2]);
          const diff = nrm(shown) !== nrm(x[3]);
          return [
            diff ? x[3] : shown,
            (x[1] || "") + (diff ? "（例句里：" + shown + (t ? "，" + t : "") + "）" : ""),
            x[2],
            x[3],
          ];
        }),
        k: K,
      };
      exMemo.set(s, o);
      return o;
    };
    const artAuto = computed(() => {
      const words = [],
        phr = [],
        sw = new Set(),
        sp = new Set();
      ART[artIdx.value][2].split("¶").forEach((para) => {
        const raw = para.replace(/\*\*|\+\+/g, "");
        enSplit(raw).forEach((s) => {
          const P = scanPhr(s);
          P.forEach((x) => {
            if (!sp.has(x[3])) {
              sp.add(x[3]);
              phr.push({ p: x[3], zh: x[1] });
            }
          });
          scanWords(s).forEach((x) => {
            if (P.some((q) => x[2] < q[2] + q[0].length && x[2] + x[0].length > q[2])) return;
            if (sw.has(x[1])) return;
            sw.add(x[1]);
            const r = x[3];
            let ps = r ? r[1][0] : "",
              zh = r ? r[1][1].split("，")[0] : "";
            const fx = FIXZ[x[1] + "|" + ps + "|" + zh];
            if (fx) {
              ps = fx[0];
              zh = fx[1];
            }
            words.push({ w: x[1], pos: ps, zh });
          });
        });
      });
      return { words, phr };
    });
    const artKeysDom = ref(null);
    const artKeys = computed(() => artKeysDom.value || artAuto.value.words);
    watch(
      [view, artIdx, stHtml],
      () => {
        artKeysDom.value = null;
        Vue.nextTick(() => {
          if (view.value !== "art") return;
          const seen = new Set(),
            out = [];
          document.querySelectorAll("article .st").forEach((st) =>
            sentKw(st).forEach((x) => {
              if (seen.has(x[3])) return;
              seen.add(x[3]);
              out.push({ w: x[3], pos: x[1], zh: x[2] });
            }),
          );
          if (out.length) artKeysDom.value = out;
        });
      },
      { flush: "post" },
    );
    const artPh = computed(() => artAuto.value.phr);
    // ===== 收藏本（演示数据：先看界面，之后换成后端的真实收藏）=====
    // k: "w" 单词 / "p" 短语；key: 单词本身或短语原文。数组前面的是最新收藏的
    // 每条：{ k: "w"/"p", key: 单词或短语原文, id: 后端给这条收藏的编号, status: 在哪个本子里 }
    //   status 是 "unknown" → 在收藏本；是 "review" → 在复习本。两个本子共用这一份数据，和后端的表一样
    const favs = ref([]);
    const favOn = !!API_BASE; // 没有后端地址（比如线上后端还没部署）时，整个收藏功能不显示
    const favState = ref("idle"),
      favErr = ref(""),
      favToast = ref("");
    let favToastT = 0; // idle 未加载 / loading 加载中 / ok 好了 / err 出错
    const toast = (m) => {
      favToast.value = m;
      clearTimeout(favToastT);
      favToastT = setTimeout(() => {
        favToast.value = "";
      }, 2800);
    };
    // 带着 token 去请求后端。网络不通返回 null；401 说明 token 过期或无效：清掉登录状态并提示重新登录
    const authFetch = async (path, opt) => {
      const o = Object.assign({}, opt || {});
      o.headers = Object.assign(
        { Authorization: "Bearer " + loadToken() },
        o.body ? { "Content-Type": "application/json" } : {},
        o.headers || {},
      );
      let r;
      try {
        r = await fetch(API_BASE + path, Object.assign({ cache: "no-store" }, o));
      } catch (e) {
        return null;
      }
      if (r.status === 401) {
        clearToken();
        clearUser();
        authUser.value = null;
        verifyMsg.value = "";
        favs.value = [];
        favState.value = "idle";
        toast("登录已过期，请重新登录");
        openLogin();
        return null;
      }
      return r;
    };
    // 登录后从后端取回这个账号的全部收藏（后端按编号从小到大返回，翻过来让最新的在最上面）
    const loadFavs = async () => {
      if (!favOn || !authUser.value) return;
      favState.value = "loading";
      const r = await authFetch("/favorites");
      if (!authUser.value) return;
      if (!r || !r.ok) {
        favErr.value = r ? "收藏加载失败（状态码 " + r.status + "）" : "连不上后端，收藏没有加载";
        favState.value = "err";
        return;
      }
      const rows = await r.json();
      // 类型不信数据库里存的 kind（以前同义词页一律存成了 w，带空格的短语被误标成单词），统一按文字重新判断：有空格=短语
      favs.value = rows
        .filter((x) => x.kind === "w" || x.kind === "p")
        .reverse()
        .map((x) => ({
          k: kindOf(x.word),
          key: x.word,
          id: x.id,
          status: x.status === "review" ? "review" : "unknown", // 除了 review，其他一律当作在收藏本
        }));
      favState.value = "ok";
    };
    const favTab = ref("all");

    /* ===== 收藏本和复习本：释义（中文意思）的显示和隐藏 =====
       有两种开关，配合着用：
       1. 右上角的眼睛 —— 总开关，一次管所有词；
       2. 点某个词的释义 —— 单独开关，只管这一个词。
       做法：不去记"每个词是显示还是隐藏"，只记"哪些词和总开关相反"。
       例子：总开关是"隐藏"，你点了 happy 的释义 → happy 被记为"相反" → 只有它显示。再点一次 → 去掉记录 → 又藏起来。 */

    // 总开关：true = 全部隐藏，false = 全部显示。默认隐藏，方便先自己回想
    const favHide = ref(true);

    // 和总开关相反的那些词，长这样：{ "whappy": true }。没记录的词就跟着总开关走
    const favFlipped = Vue.reactive({});

    // 每个词的编号：类型（w=单词，p=短语）+ 词本身，和列表里 :key 用的一样
    const meaningId = (item) => item.k + item.key;

    // 这个词的释义现在要不要藏起来？
    const isMeaningHidden = (item) => {
      const isFlipped = Boolean(favFlipped[meaningId(item)]); // 有记录 = 和总开关相反
      return isFlipped ? !favHide.value : favHide.value;
    };

    // 点某个词的释义：有记录就删掉，没记录就记上，这样每点一次就切换一次
    const toggleMeaning = (item) => {
      const id = meaningId(item);
      if (favFlipped[id]) {
        delete favFlipped[id];
      } else {
        favFlipped[id] = true;
      }
    };

    // 清空所有单独的记录，让每个词都重新听总开关的
    const clearFlipped = () => {
      Object.keys(favFlipped).forEach((id) => delete favFlipped[id]);
    };

    // 重新进入收藏本或复习本时，恢复成"全部隐藏"。
    // 从单词详情（detail）或短语详情（pdet）返回的不算，保留你刚才的样子
    watch(view, (newView, oldView) => {
      const isFromDetail = oldView === "detail" || oldView === "pdet";
      if (isBook(newView) && !isFromDetail) {
        favHide.value = true;
        clearFlipped();
      }
    });

    // 点右上角的眼睛：切换总开关，并清空单独的记录，保证"全部显示"就真的是全部
    const toggleHide = () => {
      favHide.value = !favHide.value;
      clearFlipped();
    };

    // 把一份总数据分成两个本子
    const bookWords = computed(() => favs.value.filter((item) => item.status !== "review")); // 收藏本
    const reviewWords = computed(() => favs.value.filter((item) => item.status === "review")); // 复习本

    // 收藏本里，当前分类（全部/单词/短语）要显示的词
    const favList = computed(() =>
      bookWords.value.filter((item) => favTab.value === "all" || item.k === favTab.value),
    );
    // ===== 收藏页分页 =====
    // FPS：每页条数；favPage：用户选的页码（从 0 开始）
    // favPages：总页数；favPageC：把页码"夹"在有效范围内——取消收藏后总页数可能变少，
    //   如果不夹住，就会停在一个不存在的空页上；pagedFav：当前页要显示的那 10 条（数组切片）
    const FPS = 10,
      favPage = ref(0);
    const favPages = computed(() => Math.max(1, Math.ceil(favList.value.length / FPS)));
    const favPageC = computed(() => Math.min(favPage.value, favPages.value - 1));
    const pagedFav = computed(() => favList.value.slice(favPageC.value * FPS, (favPageC.value + 1) * FPS));

    /* ===== 收藏本和复习本：循环播放一个单词 =====
       点单词左边的 ▶，就一直重复念这个词；再点一次停。
       流程：念一遍 → 念完了 → 停顿一小会儿 → 再念一遍 → ……
       什么时候会自动停：离开收藏本、翻页或切换分类让这个词看不见了、把它标成 Learned、
       点了别的发音、切到别的 App 或标签页。 */

    // 每念完一遍，再额外停多久才念下一遍，单位是毫秒（150 = 0.15 秒）。
    // 注意：AI 语音文件本身，单词念完后还带着大约 1 秒的空白，所以耳朵听到的间隔 = 那段空白 + 这里的数字。
    // 实际听起来大约隔 1 到 1.6 秒。想再短一点可以改成 0
    const LOOP_GAP = 150;

    // 正在循环的那个词；空字符串 "" 表示现在没有在循环。页面上的按钮靠它决定显示 ▶ 还是跳动的小柱子
    const loopWord = ref("");

    // "停一小会儿再念"这个闹钟的编号，记下来才能在中途把闹钟取消掉
    let loopTimer = 0;

    // 这是第几次开始循环。旧的一轮被停掉后，它的"念完了"通知可能还会晚一点才到，
    // 对一下号码就知道是旧的，不理它，免得已经停了又自己响起来
    let loopRound = 0;

    // 正在念的那条语音。存在外面是为了不让浏览器把它提前清理掉（清理掉就收不到"念完了"的通知）
    let loopUtterance = null;

    // 只负责把循环的状态清空，不负责关声音
    const resetLoop = () => {
      loopRound++; // 号码加一，旧的一轮从此作废
      clearTimeout(loopTimer); // 取消还没响的闹钟
      loopWord.value = ""; // 按钮变回 ▶
      loopUtterance = null;
    };

    // 念一遍；念完后自己安排下一遍
    const playLoopOnce = (word, round) => {
      const utterance = new SpeechSynthesisUtterance(T(word)); // 一张"要念什么"的单子
      utterance.lang = "en-GB"; // 英式发音；本机有 AI 语音就念 AI 语音，没有才用系统语音
      const voice = pick(utterance.lang); // 系统语音里挑一个最好听的英音，备用
      if (voice) utterance.voice = voice;
      utterance.rate = 0.92; // 语速，和平时点单词发音一样

      // 念完了，浏览器会来调用这个函数
      utterance.onend = () => {
        if (round !== loopRound) return; // 号码对不上：这一轮早就停了，不再继续
        loopTimer = setTimeout(() => playLoopOnce(word, round), LOOP_GAP);
      };

      // 念的时候出错了：直接停，不然会一直出错一直重试
      utterance.onerror = () => {
        if (round === loopRound) resetLoop();
      };

      loopUtterance = utterance;
      speechSynthesis.speak(utterance);
    };

    // 停止循环，并且马上关掉声音
    const stopLoop = () => {
      if (loopWord.value) speechSynthesis.cancel(); // cancel 里会顺便调用 resetLoop，见下面
    };

    // 点按钮时执行
    const toggleLoop = (word) => {
      if (!window.speechSynthesis) return; // 浏览器不支持发音
      const isPlayingThis = loopWord.value === word; // 先记下来，因为下一行会把 loopWord 清空
      speechSynthesis.cancel(); // 先关掉正在响的声音（包括另一个正在循环的词）
      playing.value = "";
      if (isPlayingThis) return; // 点的就是正在循环的词：关掉就行了
      loopWord.value = word;
      playLoopOnce(word, loopRound);
    };

    // 全站不管点哪里发音，都会先调用 speechSynthesis.cancel() 把旧声音关掉。
    // 所以在它前面加一步 resetLoop：只要有别的声音要响，循环就自动结束，不会两个声音打架
    if (window.speechSynthesis) {
      const cancelSound = speechSynthesis.cancel; // 原来的"关声音"功能
      speechSynthesis.cancel = () => {
        resetLoop();
        cancelSound();
      };
    }

    // 盯着"这个词现在还看得见吗"：
    //   在收藏本里 = 当前这一页有这个词；在复习本里 = 它就是最上面那张卡片。
    // 一旦看不见了（退出、翻页、切分类、滑走、标成 Learned），就停
    watch(
      () => {
        if (view.value === "fav") return pagedFav.value.some((item) => item.key === loopWord.value);
        if (view.value === "review") {
          const topCard = reviewDeck.value[0];
          return Boolean(topCard) && topCard.key === loopWord.value;
        }
        return false;
      },
      (isVisible) => {
        if (!isVisible) stopLoop();
      },
    );

    // 切到别的 App、别的标签页，或者锁屏：也停
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stopLoop();
    });

    const FKN = { w: "单词", p: "短语" };
    const kindOf = (t) => (/\s/.test((t || "").trim()) ? "p" : "w"); // 收藏时前端自己判断：没有空格是单词，有空格是短语
    // 数一数一个本子里：全部几个、单词几个、短语几个（分类按钮上的小数字）
    const countKinds = (words) => ({
      all: words.length,
      w: words.filter((item) => item.k === "w").length,
      p: words.filter((item) => item.k === "p").length,
    });
    const favN = computed(() => countKinds(bookWords.value)); // 收藏本的数字
    const reviewCount = computed(() => countKinds(reviewWords.value)); // 复习本的数字
    const isFav = (k, key) => {
      k = kindOf(key);
      return favs.value.some((f) => f.k === k && f.key === key);
    }; // 传进来的 k 不再信，按文字算
    const favBusy = {}; // 正在和后端通信的收藏，避免连点
    // （放在 favs / isFav 定义之后，因为 watch 在这里立刻读取 favs）收藏列表一变（点了收藏、失败回滚、从别的页面取消），就把页面上所有手工造的收藏按钮外观同步一遍
    watch(
      favs,
      () => {
        document
          .querySelectorAll(".fvmark[data-fk]")
          .forEach((b) => b.classList.toggle("on", isFav(kindOf(b.dataset.fk), b.dataset.fk)));
      },
      { deep: true },
    );
    const toggleFav = async (k, key) => {
      k = kindOf(key); // 同样按文字重新判断：同义词页/详情页传来的 'w' 可能其实是个短语
      if (!favOn) return;
      if (!authUser.value) {
        openLogin();
        loginMsg.value = "登录后才能收藏";
        return;
      }
      const bk = k + "|" + key;
      if (favBusy[bk]) return;
      favBusy[bk] = true;
      const ex = favs.value.find((f) => f.k === k && f.key === key);
      try {
        if (ex) {
          favs.value = favs.value.filter((f) => f !== ex);
          const r = await authFetch("/favorites/" + ex.id, { method: "DELETE" });
          if (!authUser.value) return;
          if (!r || !r.ok) {
            favs.value = [ex].concat(favs.value);
            toast("取消收藏失败，请重试");
          } else toast("已取消收藏"); // 成功也弹提示
        } else {
          favs.value = [{ k, key, id: null, status: "unknown" }].concat(favs.value); // 新收藏的先进收藏本
          const tmp = favs.value[0]; // 取数组里的那一份（Vue 包装过的），后面才能和数组里的对得上
          const r = await authFetch("/favorites", {
            method: "POST",
            body: JSON.stringify({ kind: k, word: key, status: "unknown" }),
          });
          if (!authUser.value) return;
          if (r && r.ok) {
            const d = await r.json();
            tmp.id = d.id;
            // 这个词如果在别的设备上早就进了复习本，后端会把原来那条返回，这里以后端的状态为准
            tmp.status = d.status === "review" ? "review" : "unknown";
            toast("收藏成功");
          } else {
            favs.value = favs.value.filter((f) => f !== tmp);
            toast("收藏失败，请重试");
          }
        }
      } finally {
        delete favBusy[bk];
      }
    };

    /* ===== 复习本 =====
       一个词的完整旅程：

         收藏 → 收藏本 ──点 Learned──→ 复习本 ──点 Learned──→ 学完（删除）
                                        ↑   │
                                        └───┘ 左右滑，或点"还没记住"：放到最后，接着看下一个

       下面三个函数负责"和后端打交道"，写法都一样：
         ① 先改页面（用户马上看到结果，不用等网络）；
         ② 再告诉后端；
         ③ 后端失败了，就把页面改回去，并弹出提示。 */

    // 一个词正在和后端通信时的记号，防止连点两下发出两次请求。和 toggleFav 共用 favBusy
    const busyKey = (item) => item.k + "|" + item.key;

    // 收藏本 → 复习本（收藏本里点 Learned）
    const moveToReview = async (item) => {
      const key = busyKey(item);
      if (favBusy[key]) return; // 上一次还没办完，不重复办
      favBusy[key] = true;
      item.status = "review"; // ① 状态一改，它就自动从收藏本消失、出现在复习本
      try {
        // ② 请求后端的新接口：POST /favorites/编号/review
        const response = await authFetch("/favorites/" + item.id + "/review", { method: "POST" });
        if (!authUser.value) return; // 等待期间登录过期了：authFetch 已经清空数据并提示，这里不用再管
        if (response && response.ok) {
          toast("已移到复习本");
        } else {
          item.status = "unknown"; // ③ 失败，放回收藏本
          toast("移到复习本失败，请重试");
        }
      } finally {
        delete favBusy[key]; // 不管成功还是失败，都把记号去掉
      }
    };

    // 刚刚学完的那个词，给"撤销"按钮用；null = 没有可以撤销的
    const lastFinished = ref(null);

    // 复习本 → 学完（复习本里点 Learned）：从收藏里彻底删除
    const finishReview = async (item) => {
      const key = busyKey(item);
      if (favBusy[key]) return;
      favBusy[key] = true;
      favs.value = favs.value.filter((other) => other !== item); // ① 先从页面上拿掉
      lastFinished.value = null;
      try {
        const response = await authFetch("/favorites/" + item.id, { method: "DELETE" }); // ② 让后端删掉
        if (!authUser.value) return;
        if (response && response.ok) {
          lastFinished.value = { k: item.k, key: item.key }; // 记下来，下面会出现"撤销"
        } else {
          favs.value = [item].concat(favs.value); // ③ 失败，放回去
          toast("操作失败，请重试");
        }
      } finally {
        delete favBusy[key];
      }
    };

    // 撤销：把刚学完的词重新存回复习本
    const undoFinish = async () => {
      const word = lastFinished.value;
      if (!word || favBusy[busyKey(word)]) return;
      const key = busyKey(word);
      favBusy[key] = true;
      try {
        // 原来那行已经删了，所以是新增一条，状态直接写成 review。编号会是新的
        const response = await authFetch("/favorites", {
          method: "POST",
          body: JSON.stringify({ kind: word.k, word: word.key, status: "review" }),
        });
        if (!authUser.value) return;
        if (response && response.ok) {
          const saved = await response.json();
          // 等待期间如果又从别处收藏了同一个词，就不要放两份
          const others = favs.value.filter((item) => item.key !== word.key);
          favs.value = [{ k: word.k, key: word.key, id: saved.id, status: saved.status }].concat(others);
          postponed.value = postponed.value.filter((id) => id !== meaningId(word)); // 让它回到最上面
          lastFinished.value = null;
        } else {
          toast("撤销失败，请重试");
        }
      } finally {
        delete favBusy[key];
      }
    };

    /* ----- 复习本：卡片的先后顺序 ----- */
    const reviewTab = ref("all"); // 当前分类：all 全部 / w 单词 / p 短语

    // 滑过去的词（还没记住）的编号，按滑走的先后排。只记在页面里，不存后端：离开复习本再进来就重新开始
    const postponed = ref([]);

    // 最终的一叠卡片：没滑过的在前面，滑过的按顺序排在最后面。第 0 张就是最上面那张
    const reviewDeck = computed(() => {
      const words = reviewWords.value.filter(
        (item) => reviewTab.value === "all" || item.k === reviewTab.value,
      );
      const fresh = words.filter((item) => !postponed.value.includes(meaningId(item)));
      const again = words
        .filter((item) => postponed.value.includes(meaningId(item)))
        .sort((a, b) => postponed.value.indexOf(meaningId(a)) - postponed.value.indexOf(meaningId(b)));
      return fresh.concat(again);
    });

    // 还没记住：把词放到最后（先从名单里去掉旧的位置，再加到末尾）
    const postpone = (item) => {
      const id = meaningId(item);
      postponed.value = postponed.value.filter((other) => other !== id).concat(id);
      delete favFlipped[id]; // 意思也恢复成跟着总开关走，下一遍轮到它时重新藏起来
    };

    /* ----- 复习本：左右滑动 -----
       手指按下 → 移动 → 松开，浏览器分别通知我们三次（pointerdown / pointermove / pointerup）。
       鼠标拖动也是同样的三个通知，所以电脑上也能滑。 */
    /* 松手时，下面两种情况满足一种，卡片就飞走；都不满足就弹回来：
         ① 慢慢拖：拖得够远（SWIPE_DISTANCE）
         ② 轻轻甩：甩得够快（FLICK_SPEED），距离很短也算 */
    const SWIPE_DISTANCE = 60; // 慢慢拖：要拖过多少像素
    const FLICK_SPEED = 0.25; // 轻轻甩：松手前的速度，单位是"每毫秒多少像素"。嫌不够灵敏就改小
    const FLICK_DISTANCE = 12; // 轻轻甩：至少也要动这么多像素，免得手抖一下就飞走
    const FLICK_TIME = 100; // 只看松手前最后 100 毫秒的速度，前面拖得多慢都不管
    const FLY_TIME = 240; // 卡片飞出去的动画时间，单位毫秒

    // 滑动的状态：
    //   x          卡片现在横着偏了多少像素，正数偏右，负数偏左
    //   isDragging 手指正拖着它
    //   isFlying   正在播放离开的动画，这时不接受新的操作
    //   isLearned  这次离开是因为点了 Learned（往上升起并变淡，和滑走的样子区分开）
    const swipe = Vue.reactive({ x: 0, isDragging: false, isFlying: false, isLearned: false });
    let startX = 0; // 手指按下时的位置
    let startY = 0;
    let activePointer = null; // 正按着的那根手指（或鼠标）的编号；null 就是没有按着
    let track = []; // 最近 100 毫秒里手指经过的位置，每一项是 { x 位置, time 时间 }，用来算甩得多快
    let justDragged = false; // 刚才是不是拖动过（用来分清"拖动"和"点击"）
    let flyTimer = 0; // 飞走动画的定时器
    let finishFlying = null; // 飞走动画结束时要做的事；null 就是现在没有卡片在飞

    /* 为什么"移动"和"松开"要让整个窗口（window）来听，而不是让卡片来听：
       以前只有卡片在听。在卡片边上按下、很快甩到卡片外面再松手，卡片就听不到"松开"，
       它以为你还按着，鼠标一回来就跟着跑，像粘在鼠标上。
       窗口包住了整个页面，在哪里松手它都听得到。 */
    const listenPointer = () => {
      window.addEventListener("pointermove", swipeMove);
      window.addEventListener("pointerup", swipeEnd);
      window.addEventListener("pointercancel", swipeCancel); // 系统打断，比如来电话、变成上下滚动
      window.addEventListener("blur", swipeCancel); // 按着的时候切到了别的窗口
    };
    // 松手以后就不用再听了，要一个一个取消掉，不然每滑一次就多听一份
    const unlistenPointer = () => {
      window.removeEventListener("pointermove", swipeMove);
      window.removeEventListener("pointerup", swipeEnd);
      window.removeEventListener("pointercancel", swipeCancel);
      window.removeEventListener("blur", swipeCancel);
    };

    // 手指按下：记住起点
    const swipeStart = (event) => {
      if (event.button > 0) return; // 按的是鼠标右键，不理
      if (activePointer !== null) return; // 已经有一根手指在滑了，第二根手指不理
      // 上一张还在飞：让它马上飞完，这样连着快滑也不会漏掉
      if (finishFlying) finishFlying();
      activePointer = event.pointerId;
      justDragged = false;
      startX = event.clientX;
      startY = event.clientY;
      track = [{ x: event.clientX, time: event.timeStamp }]; // 从按下的地方开始记
      listenPointer();
    };

    // 手指移动：卡片跟着手指走
    const swipeMove = (event) => {
      if (event.pointerId !== activePointer) return; // 不是刚才按下的那根手指
      // 双保险：鼠标在动，但是一个键都没按着，说明已经松手了，只是"松开"的通知丢了
      // （比如 Mac 上按住 control 点击，会弹出菜单，把"松开"吃掉）
      if (event.pointerType === "mouse" && event.buttons === 0) {
        swipeCancel();
        return;
      }
      // 记下现在的位置和时间，太早以前的丢掉
      track.push({ x: event.clientX, time: event.timeStamp });
      track = track.filter((point) => event.timeStamp - point.time <= FLICK_TIME);

      const moveX = event.clientX - startX;
      const moveY = event.clientY - startY;
      if (!swipe.isDragging) {
        // 刚开始动：横着动超过 8 像素、而且横的比竖的多，才算在滑卡片。这样上下滚页面、普通点击都不受影响
        if (Math.abs(moveX) < 8 || Math.abs(moveX) < Math.abs(moveY)) return;
        swipe.isDragging = true;
        justDragged = true;
      }
      swipe.x = moveX;
    };

    // 算松手前甩得多快：速度 = 走了多远 ÷ 用了多久。正数是往右甩，负数是往左甩
    const flickSpeed = (now) => {
      const recent = track.filter((point) => now - point.time <= FLICK_TIME);
      if (!recent.length) return 0; // 松手前停住了 100 毫秒以上，不算甩
      const first = recent[0];
      const last = recent[recent.length - 1];
      return (last.x - first.x) / Math.max(now - first.time, 1); // 至少按 1 毫秒算，避免除以 0
    };

    // 手指松开：拖得够远，或者甩得够快，就飞走；不然弹回原位
    const swipeEnd = (event) => {
      if (event.pointerId !== activePointer) return;
      activePointer = null;
      unlistenPointer();
      if (!swipe.isDragging) return; // 根本没拖动，只是点了一下
      swipe.isDragging = false;
      const speed = flickSpeed(event.timeStamp);
      // Math.abs 是"去掉正负号"：往左往右都一样，只看大小
      const isFar = Math.abs(swipe.x) > SWIPE_DISTANCE;
      const isFlick = Math.abs(speed) > FLICK_SPEED && Math.abs(swipe.x) > FLICK_DISTANCE;
      // 卡片偏右、手却在往左甩（或者反过来），说明你反悔了，想把它放回去，那就不飞走。
      // 两个数同正或同负，乘起来大于 0，就是同一个方向
      const isBack = Math.abs(speed) > FLICK_SPEED && speed * swipe.x < 0;
      if ((isFar || isFlick) && !isBack) {
        skipCard(swipe.x > 0 ? 1 : -1); // 往哪边滑，就往哪边飞
      } else {
        swipe.x = 0; // 滑得不够远，弹回来
      }
    };

    // 滑动被打断：弹回原位，什么都不做
    const swipeCancel = () => {
      activePointer = null;
      unlistenPointer();
      swipe.isDragging = false;
      if (!swipe.isFlying) swipe.x = 0;
    };

    // 让最上面那张卡片离开。滑动和 Learned 按钮共用这一段，区别只在最后做什么（whenGone）
    const removeTopCard = (whenGone) => {
      const item = reviewDeck.value[0];
      if (!item || swipe.isFlying) return; // 没有卡片，或者上一张还没飞完
      swipe.isFlying = true;
      // 飞完以后要做的事。先存起来：平时等动画播完再做；要是你急着滑下一张，swipeStart 会提前叫它
      finishFlying = () => {
        clearTimeout(flyTimer); // 已经做了，就取消定时器，免得再做第二遍
        finishFlying = null;
        whenGone(item);
        swipe.x = 0;
        swipe.isFlying = false;
        swipe.isLearned = false;
      };
      // 等动画播完，再真正处理数据；不等的话卡片会瞬间消失，看不到动画
      flyTimer = setTimeout(finishFlying, FLY_TIME);
    };

    // 还没记住，看下一个（左右滑，或点"还没记住"）。
    // direction 只决定往哪边飞：1 = 右，-1 = 左，结果完全一样，都是放到最后
    const skipCard = (direction) => {
      if (swipe.isFlying || !reviewDeck.value.length) return; // 上一张还在飞，或者一张卡片都没有
      swipe.x = direction * (window.innerWidth + 100); // 目标在屏幕外面，样式里的过渡动画会让它飞过去
      removeTopCard(postpone);
    };

    // 记住了（只有点 Learned 按钮才会执行）：卡片往上升起消失，然后从收藏里删除
    const learnCard = () => {
      if (swipe.isFlying) return;
      swipe.isLearned = true;
      removeTopCard(finishReview);
    };

    // 拖动完松手时，浏览器还会补发一次"点击"。不拦的话，滑卡片会误触发音或打开详情
    const blockClickAfterDrag = (event) => {
      if (!justDragged) return;
      justDragged = false;
      event.stopPropagation();
      event.preventDefault();
    };

    // 每张卡片的位置。index 0 是最上面那张，跟着手指动；后面的缩小一点、往下挪一点，露出边
    const cardStyle = (index) => {
      if (index === 0 && swipe.isLearned) {
        return { zIndex: 3, transform: "translateY(-120px)", opacity: 0 }; // 点了 Learned：上升并变淡
      }
      if (index === 0) {
        return {
          zIndex: 3,
          transform: `translateX(${swipe.x}px) rotate(${swipe.x / 24}deg)`, // 偏得越远，歪得越多
        };
      }
      return { zIndex: 3 - index, transform: `translateY(${index * 12}px) scale(${1 - index * 0.05})` };
    };

    // 拖动时卡片上"还没记住"提示的深浅：0 = 看不见，1 = 最清楚。滑得越远越清楚，往哪边滑都一样
    const stampStyle = () => ({
      opacity: Math.min(1, Math.abs(swipe.x) / SWIPE_DISTANCE),
      // 卡片往右走，提示就放左边；往左走，就放右边。这样它总在还看得见的那一侧，不会跟着跑出屏幕
      left: swipe.x > 0 ? "24%" : "76%",
    });

    // 电脑上可以按键盘的 ← → 代替滑动，同样都是"看下一个"
    document.addEventListener("keydown", (event) => {
      if (view.value !== "review" || loginOpen.value) return; // 不在复习本，或者登录窗口开着，不管
      if (event.key === "ArrowRight") skipCard(1);
      if (event.key === "ArrowLeft") skipCard(-1);
    });

    // 重新进入复习本：从头开始。从详情页回来的不算，保留刚才的顺序
    watch(view, (newView, oldView) => {
      const isFromDetail = oldView === "detail" || oldView === "pdet";
      if (oldView === "review") swipeCancel(); // 离开复习本时如果还按着，就当作松手，回来时卡片是正的
      if (newView === "review" && !isFromDetail) {
        postponed.value = [];
        lastFinished.value = null;
      }
    });
    // 退出登录后，不能再撤销上一个账号的操作
    watch(authUser, (user) => {
      if (!user) lastFinished.value = null;
    });
    const pcur = ref(null); // 当前短语详情的那一行数据（短语库或连接词库里的一行）
    // 按文字找短语：先在短语库、连接词库里找（有完整的释义、用法、例句）；找不到就用"全部短语表"里的中文意思凑一个简单版
    let PHL = null;
    const phrRow = (t) => {
      const l = String(t || "")
        .toLowerCase()
        .trim();
      if (!l) return null;
      if (!PHL) {
        PHL = new Map();
        PH.concat(LK).forEach((r) => {
          const k = String(r[2]).toLowerCase().trim();
          if (!PHL.has(k)) PHL.set(k, r);
        });
      }
      if (PHL.has(l)) return PHL.get(l);
      if (!IPH) IPH = buildIPH();
      return IPH.has(l) ? ["短语", "", l, IPH.get(l) || "", "B", "", "", ""] : null;
    };
    const phrKey = (t) => {
      const r = phrRow(t);
      return r
        ? r[2]
        : String(t || "")
            .toLowerCase()
            .trim();
    }; // 收藏用的标准写法
    let pOrigin = null; // 从哪个页面点进的短语详情，返回时回去
    const openPhr = (t) => {
      const r = phrRow(t);
      if (!r) {
        toast("词库里找不到这条短语");
        return;
      }
      if (view.value !== "pdet") {
        if (view.value === "art") {
          const st = document.querySelector("article .st.sel");
          artSel = st ? { idx: artIdx.value, i: st.dataset.i, y: window.scrollY } : null;
        }
        pOrigin = { view: view.value, y: window.scrollY };
      }
      pcur.value = r;
      tip.value = null;
      view.value = "pdet";
      window.scrollTo({ top: 0 });
    };
    const wk = (w) => {
      w = (w || "").toLowerCase();
      return !DICT[w] && FORM[w] ? FORM[w] : w;
    }; // 和详情页一致：词形变化先还原成词典里的原形再收藏
    const favMeaning = (f) => {
      if (f.k === "w") {
        const n = NU[f.key];
        if (n) return n[0] + " " + n[1];
        const d = DICT[f.key];
        if (d) return d.split("\n")[0];
      }
      const r = phrRow(f.key);
      return r ? r[3] : "";
    };
    const openFav = (f) => {
      const r = phrRow(f.key);
      if (f.k === "w" && (DICT[f.key] || FORM[f.key] || !r)) {
        openDetail(f.key);
        return;
      }
      openPhr(f.key);
    };
    const back = () => {
      if (view.value === "pdet") {
        const o = pOrigin || { view: "phr", y: 0 };
        view.value = o.view;
        setTimeout(() => window.scrollTo({ top: o.y }), 30);
        return;
      }
      if (view.value === "tdet") {
        view.value = "tips";
        return;
      }
      if (view.value === "gdet") {
        view.value = "gram";
        return;
      }
      if (view.value === "gram" && gpart.value) {
        gpart.value = "";
        return;
      }
      if (isBook(view.value)) {
        const o = favFrom || { view: "home", y: 0 };
        view.value = o.view;
        setTimeout(() => window.scrollTo({ top: o.y }), 30);
        return;
      }
      if (view.value === "art") {
        view.value = "cat";
        return;
      }
      if (view.value === "cat") {
        view.value = "topics";
        return;
      }
      if (view.value === "detail") {
        if (dstack.value.length > 1) {
          jumpTo(dstack.value.length - 2);
          return;
        }
        const o = origin || { view: "home", y: 0 };
        view.value = o.view;
        dstack.value = [];
        setTimeout(() => window.scrollTo({ top: o.y }), 30);
        return;
      }
      view.value = view.value === "art" ? "topics" : "home";
    };
    const toggleQuiz = () => {
      quiz.value = !quiz.value;
      shown.value = {};
    };
    watch([view, artIdx], () => window.scrollTo(0, 0));
    // ===== 单词详情 =====
    const detailW = ref("");
    const TAGN = { z: "中考", g: "高考", 4: "四级", 6: "六级", k: "考研", t: "托福", i: "雅思", r: "GRE" };
    const WL3 = new Set([
      "spe",
      "vis",
      "vid",
      "duc",
      "cap",
      "mit",
      "pos",
      "pon",
      "sci",
      "aud",
      "bio",
      "gen",
      "nov",
      "fer",
      "voc",
      "vok",
      "ven",
      "geo",
    ]);
    let DKEYS = null,
      SYNIDX = null;
    const SFXSET = new Set(
      "ance ence ant ent ion ions ive ous al ic ity ly ment ness able ible y e er or ism ist ize ise ate ful less ing ed s es ary ure age dom hood ship".split(
        " ",
      ),
    );
    const keyOK = (x) => !!(DICT[x] || NU[x]);
    const lev = (a, b, max) => {
      if (Math.abs(a.length - b.length) > max) return max + 1;
      let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        let mn = i;
        for (let j = 1; j <= b.length; j++) {
          const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
          cur.push(v);
          if (v < mn) mn = v;
        }
        if (mn > max) return max + 1;
        prev = cur;
      }
      return prev[b.length];
    };
    const brief = (w) => {
      const r = lookup(w);
      const ip = IPA[w] ? IPA[w].split("|") : null;
      return {
        w,
        pos: r ? r[1][0] : "",
        zh: r ? r[1][1] : "",
        ipa: ip ? (lang.value === "uk" ? ip[0] : ip[1] || ip[0]) : "",
      };
    };
    const detInfo = (w) => {
      const d = DET[w];
      if (!d) return null;
      const [f, c, o, t] = d.split(",");
      return {
        rank: +f,
        collins: +c,
        oxford: +o,
        tags: t
          .split("")
          .map((x) => TAGN[x])
          .filter(Boolean),
        ielts: t.includes("i"),
      };
    };
    const FAMSFX =
      "s es ed d ing er ers or ors ist ists ion ions ation ations ition ment ments ness ity ities al ally ial ic ical ically ive ively ous ously able ably ible ibly ful fully less ly y ize ise izes ises ized ised ization isation ance ence ant ants ent ents ency ancy ary ure ism ships ship hood ity ify ify ee ees age ings".split(
        " ",
      );
    const famOf = (w) => {
      if (!/^[a-z]+$/.test(w) || w.length < 4) return [];
      const S = new Set([w]);
      FAMSFX.concat(["ication", "ication", "ations", "ally", "ily", "ingly", "edly"]).forEach((sf) => {
        if (w.endsWith(sf) && w.length - sf.length >= 3) {
          const r = w.slice(0, -sf.length);
          S.add(r);
          S.add(r + "e");
          if (r.endsWith("i")) S.add(r.slice(0, -1) + "y");
          if (/(.)\1$/.test(r)) S.add(r.slice(0, -1));
        }
      });
      if (w.endsWith("e")) S.add(w.slice(0, -1));
      if (w.endsWith("y")) S.add(w.slice(0, -1) + "i");
      const IRR = [
        ["de", "sion"],
        ["de", "sive"],
        ["de", "sively"],
        ["yse", "ysis"],
        ["yze", "ysis"],
        ["yse", "ytic"],
        ["yze", "ytic"],
        ["yze", "yst"],
        ["yse", "yst"],
        ["ete", "etition"],
        ["ete", "etitive"],
        ["ete", "etitor"],
        ["ibe", "iption"],
        ["ceive", "ception"],
        ["ceive", "ceptive"],
        ["pose", "position"],
        ["ose", "osition"],
        ["ain", "ention"],
        ["end", "ension"],
        ["ond", "onsion"],
        ["ish", "ishment"],
        ["ve", "tion"],
        ["ve", "tive"],
        ["be", "ption"],
        ["ize", "ization"],
        ["fy", "fication"],
        ["ply", "plication"],
        ["ceed", "cess"],
        ["cede", "cession"],
        ["ume", "umption"],
        ["claim", "clamation"],
        ["ound", "onding"],
        ["ent", "ence"],
        ["ate", "ation"],
        ["ct", "ction"],
        ["ct", "ctive"],
        ["ic", "ician"],
        ["ph", "phic"],
        ["ure", "ural"],
        ["ous", "osity"],
        ["ble", "bility"],
        ["ent", "ency"],
        ["al", "alize"],
        ["ar", "arity"],
        ["gy", "gical"],
        ["gy", "gist"],
        ["my", "mist"],
        ["my", "mic"],
        ["ny", "nic"],
      ];
      const irr = new Set();
      IRR.forEach(([a, b]) => {
        if (w.endsWith(a) && w.length - a.length >= 3) irr.add(w.slice(0, -a.length) + b);
        if (w.endsWith(b) && w.length - b.length >= 3) irr.add(w.slice(0, -b.length) + a);
      });
      const out = new Map();
      irr.forEach((c) => {
        if (c === w || !DICT[c] || FORM[c]) return;
        const d = DET[c];
        const rk = d ? +d.split(",")[0] : 0;
        if (!rk || rk > 45000 || c.slice(0, 3) !== w.slice(0, 3)) return;
        out.set(c, rk);
      });
      S.forEach((s) => {
        if (s.length < 3) return;
        FAMSFX.concat([""]).forEach((sf) => {
          const cs = [s + sf];
          if (s.endsWith("e") && /^[aeiouy]/.test(sf)) cs.push(s.slice(0, -1) + sf);
          if (s.endsWith("y") && sf) cs.push(s.slice(0, -1) + "i" + sf);
          cs.forEach((c) => {
            if (c === w || out.has(c) || !DICT[c]) return;
            if (FORM[c]) return;
            if (c.slice(0, 3) !== w.slice(0, 3)) return;
            const d = DET[c];
            const rk = d ? +d.split(",")[0] : 0;
            if (!rk || rk > 45000) return;
            if (FORM[w] === c || FORM[c] === w) return;
            if (c.length < 4) return;
            {
              let cp = 0;
              while (cp < c.length && cp < w.length && c[cp] === w[cp]) cp++;
              const a1 = w.slice(cp),
                b1 = c.slice(cp);
              if (a1 && b1 && a1.length <= 1 && b1.length <= 1) return;
            }
            out.set(c, rk);
          });
        });
      });
      return [...out.entries()]
        .sort((a, b) => a[1] - b[1])
        .slice(0, 12)
        .map((x) => x[0]);
    };
    let SPOOL = null;
    const getPool = () => {
      if (SPOOL) return SPOOL;
      SPOOL = [];
      const seen = new Set();
      const add = (s, t, src, pri) => {
        s = (s || "").replace(/\*\*|\+\+/g, "").trim();
        if (!s || seen.has(s)) return;
        seen.add(s);
        SPOOL.push({ s, t: t || "", src, pri });
      };
      for (const k in EX) add(EX[k][0], EX[k][1], "雅思例句", 0);
      PH.forEach((r) => add(r[6], r[7], "短语例句", 1));
      LK.forEach((r) => add(r[6], r[7], "连接词例句", 1));
      ART.forEach((a) => {
        const e = enSplit(a[2].replace(/\*\*|\+\+/g, "").replace(/¶/g, " "));
        const z = zhSplit(a);
        if (e.length !== z.length) return;
        e.forEach((s, i) => {
          const n = s.split(/\s+/).length;
          if (n >= 8 && n <= 32) add(s, z[i], "话题文章 · " + ACATS[a[5]][0], 2);
        });
      });
      return SPOOL;
    };
    const poolFind = (c, max, skip) => {
      const rx = new RegExp("\\b" + c.replace(/[^a-z]/g, "") + "(s|es|d|ed|ing|ly|ion|ions)?\\b", "i");
      const out = [];
      const P = getPool();
      for (let pri = 0; pri < 3 && out.length < max; pri++) {
        for (const x of P) {
          if (out.length >= max) break;
          if (x.pri !== pri || (skip && skip.has(x.s)) || !rx.test(x.s)) continue;
          out.push({ s: x.s.replace(rx, (m) => "**" + m + "**"), t: x.t, src: x.src, raw: x.s });
        }
      }
      return out;
    };
    const exFor = (c) => {
      if (XE[c] && XE[c][0]) return { s: XE[c][0][0], t: XE[c][0][1] };
      const r = poolFind(c, 1);
      return r.length ? { s: r[0].s, t: r[0].t } : null;
    };
    const phrOf = (w, fam) => {
      const ws = [w].concat(fam).concat(
        Object.keys(FORM)
          .filter((k) => FORM[k] === w)
          .slice(0, 6),
      );
      const re = new RegExp(
        "(^|[^a-z])(" +
          ws
            .map((x) => x.replace(/[^a-z]/g, ""))
            .filter(Boolean)
            .join("|") +
          ")($|[^a-z])",
        "i",
      );
      const seen = new Set(),
        res = [];
      const push = (ph, zh, tag, src, en, zh2) => {
        const k = ph.toLowerCase();
        if (seen.has(k) || ph.indexOf(" ") < 0 || !re.test(ph)) return;
        seen.add(k);
        res.push({ ph, zh, tag, src, ex: en ? { s: en, t: zh2 || "" } : null });
      };
      (XP[w] || []).forEach((x) => {
        const k = x[0].toLowerCase();
        if (seen.has(k)) return;
        seen.add(k);
        res.push({ ph: x[0], zh: x[1], tag: "", src: "短语", ex: x[2] ? { s: x[2], t: x[3] || "" } : null });
      });
      PH.forEach((r) => {
        if (r[0].indexOf("学术搭配") !== 0) push(r[2], r[3], r[4], "短语", r[6], r[7]);
      });
      LK.forEach((r) => push(r[2], r[3], r[4], "连接", r[6], r[7]));
      res.sort((a, b) => a.ph.length - b.ph.length);
      const n0 = res.length;
      PH.forEach((r) => {
        if (r[0].indexOf("学术搭配") === 0) push(r[2], r[3], r[4], "搭配", "", "");
      });
      const acl = res.splice(n0).sort((a, b) => a.ph.length - b.ph.length);
      return res.slice(0, 14).concat(acl.slice(0, 8));
    };
    const buildDetail = (w0) => {
      const lw = w0.toLowerCase().replace(/’/g, "'");
      const r = lookup(lw);
      const w = r ? r[0] : lw;
      const senses = r ? r[2] : [];
      const ipaUk = (IPA[w] || "").split("|")[0]; // 只用英式音标
      const info = detInfo(w);
      let tier = "",
        tierNote = "",
        band = "";
      if (info && info.rank) {
        const k = info.rank;
        tier =
          k <= 2000 ? "极常用" : k <= 5000 ? "常用" : k <= 10000 ? "较常用" : k <= 20000 ? "进阶" : "较少见";
        band = k <= 3000 ? "5–6" : k <= 7000 ? "6–6.5" : k <= 12000 ? "6.5–7.5" : "7.5+";
        tierNote =
          k <= 3000
            ? "基础词：Band 5–6 就该掌握"
            : k <= 7000
              ? "核心词：Band 6–6.5 常用"
              : k <= 12000
                ? "进阶词：Band 6.5–7.5 用来拉分"
                : "高阶词：Band 7.5+ 才常见，不必强求";
      }
      // 同义词组
      if (!SYNIDX) {
        SYNIDX = Object.create(null); // 建一张完全空白的表（不带内置的隐藏名字，原因见文件开头）
        SYN.forEach((g) => {
          [g[0]].concat(g[1].split(" · ")).forEach((x) => {
            (SYNIDX[x.toLowerCase()] = SYNIDX[x.toLowerCase()] || []).push(g);
          });
        });
      }
      const groups = (() => {
        const seen = new Set([w]),
          ws = [];
        const sb = !SYNIDX[w] && FORM[w] && SYNIDX[FORM[w]] ? FORM[w] : w;
        seen.add(sb);
        (SYNIDX[sb] || []).forEach((g) => {
          [g[0]].concat(g[1].split(" · ")).forEach((x) => {
            const k = x.toLowerCase();
            if (seen.has(k)) return;
            seen.add(k);
            ws.push(brief(x));
          });
        });
        if (!ws.length) {
          const cpl = (a, b) => {
            let i = 0;
            while (i < a.length && i < b.length && a[i] === b[i]) i++;
            return i;
          };
          const fm = famOf(w).filter(
            (f) => (SYNIDX[f] || []).length && keyOK(f) && cpl(w, f) >= w.length * 0.7,
          );
          const f0 = fm.sort(
            (a, b) => (DET[a] ? +DET[a].split(",")[0] : 99999) - (DET[b] ? +DET[b].split(",")[0] : 99999),
          )[0];
          if (f0) {
            (SYNIDX[f0] || []).forEach((g) => {
              [g[0]].concat(g[1].split(" · ")).forEach((x) => {
                const k = x.toLowerCase();
                if (seen.has(k)) return;
                seen.add(k);
                ws.push(brief(x));
              });
            });
            if (ws.length) return [{ head: "all", zh: "", words: ws, from: f0 }];
          }
        }
        return ws.length ? [{ head: "all", zh: "", words: ws }] : [];
      })();
      // 易混词
      const conf = [];
      const seenC = new Set([w]);
      CONF.forEach((g) => {
        if (g.includes(w))
          g.forEach((x) => {
            if (!seenC.has(x) && keyOK(x)) {
              seenC.add(x);
              conf.push(brief(x));
            }
          });
      });
      const curated = conf.length;
      if (!DKEYS) DKEYS = Object.keys(DICT).filter((k) => /^[a-z]+$/.test(k));
      const look = [];
      if (w.length >= 4 && /^[a-z]+$/.test(w) && !(info && info.rank && info.rank <= 1000)) {
        const mx = w.length >= 7 ? 2 : 1;
        DKEYS.forEach((k) => {
          if (seenC.has(k) || k === w || Math.abs(k.length - w.length) > 1 || k.length < 4) return;
          if (k.startsWith(w) || w.startsWith(k)) return;
          {
            let cp = 0;
            while (cp < k.length && cp < w.length && k[cp] === w[cp]) cp++;
            const a1 = w.slice(cp),
              b1 = k.slice(cp);
            if (cp >= 4 && (!a1 || SFXSET.has(a1)) && (!b1 || SFXSET.has(b1))) return;
          }
          if (FORM[k] === w || FORM[w] === k || (FORM[k] && FORM[k] === FORM[w])) return;
          if (k[0] !== w[0] && k.slice(-3) !== w.slice(-3)) return;
          const dd = lev(w, k, mx);
          if (dd > mx) return;
          const di = detInfo(k);
          if (!di || !di.rank || di.rank > 25000) return;
          look.push([dd, di.rank, k]);
        });
        look.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        look.slice(0, 6).forEach((x) => {
          seenC.add(x[2]);
          conf.push(brief(x[2]));
        });
      }
      // 例句
      const ex = [],
        seenS = new Set();
      if (EX[w]) {
        const k0 = EX[w][0].replace(/\*\*/g, "");
        seenS.add(k0);
        ex.push({ s: EX[w][0], t: EX[w][1], src: "雅思例句" });
      }
      (XE[w] || []).forEach((x) => {
        const k1 = x[0].replace(/\*\*/g, "");
        if (ex.length < 5 && !seenS.has(k1)) {
          seenS.add(k1);
          ex.push({ s: x[0], t: x[1], src: "雅思例句" });
        }
      });
      poolFind(w, 5, seenS).forEach((x) => {
        if (ex.length < 5 && !seenS.has(x.raw)) {
          seenS.add(x.raw);
          ex.push({ s: x.s, t: x.t, src: x.src });
        }
      });
      // 词根词缀
      const parts = [];
      let stem = w;
      for (const [p, m] of PRE) {
        if (w.startsWith(p) && w.length - p.length >= 3) {
          const rest = w.slice(p.length);
          if (keyOK(rest) || keyOK(rest + "e") || ROOTS.some((x) => rest.startsWith(x[0]))) {
            parts.push({ t: p + "-", m, k: "前缀" });
            stem = rest;
            break;
          }
        }
      }
      let sfx = null;
      for (const [sx, m] of SUF) {
        if (stem.endsWith(sx) && stem.length - sx.length >= 3) {
          const base = stem.slice(0, -sx.length);
          if (
            keyOK(base) ||
            keyOK(base + "e") ||
            keyOK(base.replace(/i$/, "y")) ||
            ROOTS.some((x) => base.includes(x[0]) && (x[0].length >= 4 || WL3.has(x[0])))
          ) {
            sfx = { t: "-" + sx, m, k: "后缀" };
            stem = base;
            break;
          }
        }
      }
      const roots = ROOTS.filter((x) => (x[0].length >= 4 || WL3.has(x[0])) && stem.includes(x[0]))
        .sort((a, b) => b[0].length - a[0].length)
        .slice(0, 2);
      if (roots.length) parts.push({ t: roots[0][0], m: roots[0][1], k: "词根" });
      else if (parts.length || sfx)
        parts.push({
          t: stem,
          m: keyOK(stem) || keyOK(stem + "e") ? (lookup(stem) || [0, ["", ""]])[1][1] : "",
          k: "词干",
        });
      if (sfx) parts.push(sfx);
      const forms = Object.keys(FORM)
        .filter((k) => FORM[k] === w)
        .slice(0, 8);
      // 总结
      const ps = senses.map((x) => x[0]).join("、");
      let sm = "";
      if (senses.length) {
        sm +=
          T(w) +
          "：" +
          (info && info.rank ? tier + "词" : "词") +
          (senses.length > 1
            ? "，常见词性有 " + ps + "，用在不同句子里意思不同，看词性再选义项"
            : "，词性是 " + ps) +
          "。";
        if (info && info.ielts) sm += "它在雅思词表里。";
        else if (info && info.tags.length)
          sm += "它出现在" + info.tags.slice(0, 3).join("、") + "词表里，雅思里不算高频考点。";
        if (groups.length)
          sm +=
            "写作和口语里可以和 " +
            groups[0].words
              .slice(0, 3)
              .map((x) => T(x.w))
              .join("、") +
            " 互相替换，注意词性和搭配要对得上。";
        if (curated)
          sm +=
            "容易和 " +
            conf
              .slice(0, curated)
              .map((x) => T(x.w))
              .join("、") +
            " 搞混，造句前先核对意思。";
        else if (conf.length)
          sm +=
            "拼写和 " +
            conf
              .slice(0, 3)
              .map((x) => T(x.w))
              .join("、") +
            " 比较像，记的时候留意区别。";
        if (parts.length > 1)
          sm += "构词上可以拆成 " + parts.map((x) => x.t).join(" + ") + "，借此帮助记忆。";
      } else sm = "词典里暂时没有收录这个词的更多信息。";
      const fam = famOf(w)
        .map(brief)
        .filter((x) => {
          const b = w.replace(/e$/, "");
          const inf = [
            w + "s",
            w + "es",
            w + "d",
            w + "ed",
            w + "ing",
            b + "ing",
            b + "ed",
            w.replace(/y$/, "ied"),
          ].includes(x.w);
          return !inf || /^adj/.test(x.pos);
        })
        .map((x) => {
          const z = x.zh.split(/[，；;]/)[0];
          return Object.assign({}, x, { zh: z.length > 10 ? z.slice(0, 10) : z, ex: exFor(x.w) });
        });
      const phr = phrOf(
        w,
        fam.map((x) => x.w),
      );
      return {
        fam,
        phr,
        w,
        senses,
        ipaUk,
        info,
        tier,
        tierNote,
        band,
        groups,
        conf,
        curated,
        ex,
        parts,
        forms,
        sm,
      };
    };
    const dt = computed(() => (detailW.value ? buildDetail(detailW.value) : null));

    /* 离线语音包：把音频下载到手机浏览器里，点发音时由 sw.js 直接从手机里取 */
    const PKA = window.__AUDB || "https://audio.goenkon.com/",
      PKC = "ielts-audio-v1" /* 旧版：Cache API 单个大缓存 */,
      PKS = "ielts-audio-v2-"; /* 旧版：Cache API 256 个小缓存 */
    const pkOpen = Vue.ref(false);
    const techOpen = Vue.ref(false); // 首页"技术栈"弹窗开/关
    const pack = Vue.reactive({
      ok: false,
      total: 0,
      done: 0,
      run: false,
      scan: false,
      fi: "",
      fail: 0,
      msg: "",
      usage: "",
      usedMB: 0, // 本机已用多少 MB（只有数字，方便判断；usage 是给人看的文字）
      del: false, // 正在删除
    });
    let pkIds = [],
      pkStop = false;
    const LOC = (window.__clipLoc = window.__clipLoc || new Set());
    const pkUsage = async () => {
      try {
        const e = await navigator.storage.estimate();
        pack.usedMB = Math.round((e.usage || 0) / 1048576);
        pack.usage =
          Math.round((e.usage || 0) / 1048576) +
          " MB" +
          (e.quota ? "（可用约 " + Math.round(e.quota / 1048576) + " MB）" : "");
      } catch (x) {}
    };
    /* "已下载"清单：localStorage 里留一份用来一打开就知道；以 IndexedDB 里实际的键为准校准 */
    const PKR = "ielts_pk_done_v3";
    const recLoad = () => {
      try {
        const t = localStorage.getItem(PKR);
        if (t === null) return null;
        return new Set(t.replace(/^v3:/, "").split(",").filter(Boolean));
      } catch (e) {
        return null;
      }
    };
    let recT = 0;
    const recSave = (now) => {
      clearTimeout(recT);
      const f = () => {
        try {
          localStorage.setItem(PKR, "v3:" + Array.from(LOC).join(","));
        } catch (e) {}
      };
      if (now) f();
      else recT = setTimeout(f, 2000);
    };
    const pkPool = async (n, total, fn) => {
      let p = 0;
      await Promise.all(
        Array.from({ length: n }, async () => {
          while (!pkStop) {
            const i = p++;
            if (i >= total) return;
            await fn(i);
          }
        }),
      );
    };
    const pkSync = async () => {
      try {
        const ks = await window.__idbKeys();
        const ok = new Set(pkIds);
        LOC.clear();
        ks.forEach((k) => {
          if (ok.has(k)) LOC.add(k);
        });
        pack.done = LOC.size;
        recSave(true);
      } catch (e) {}
    };
    const pkLegacy = async () => {
      try {
        if (!window.caches) return [];
        return (await caches.keys()).filter((k) => k === PKC || k.indexOf(PKS) === 0);
      } catch (e) {
        return [];
      }
    };
    const pkInit = async () => {
      pack.ok = true;
      pack.msg = "正在连接语音服务器…";
      try {
        if (!window.indexedDB) {
          pack.msg = "当前环境不支持离线语音包（预览页里属正常，请在正式网站使用）。";
          return;
        }
        try {
          if (navigator.serviceWorker)
            navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
        } catch (e) {}
        const r0 = await fetch(PKA + "manifest.txt?v=" + Math.floor(Date.now() / 600000));
        if (!r0.ok) {
          pack.msg = "连不上语音服务器。";
          return;
        }
        pkIds = Array.from(new Set((await r0.text()).split(/\s+/).filter(Boolean)));
        if (pkIds.length < 100) {
          pack.msg = "语音清单不完整。";
          return;
        }
        pack.total = pkIds.length;
        pack.msg = "";
        const rec = recLoad();
        if (rec) {
          const ok = new Set(pkIds);
          rec.forEach((i) => {
            if (ok.has(i)) LOC.add(i);
          });
          pack.done = LOC.size;
        }
        await pkSync();
        pkUsage();
        let lg = false;
        try {
          lg = localStorage.getItem("ielts_pk_legacy_done") !== "1";
        } catch (e) {}
        if (lg) {
          const old = await pkLegacy();
          if (old.length) {
            if (LOC.size < pkIds.length) {
              pack.msg = "正在把旧语音包搬到更快的存储里（不耗流量，几分钟，请保持页面开着）…";
              pkStart();
            } else {
              for (const k of old) {
                try {
                  await caches.delete(k);
                } catch (e) {}
              }
              try {
                localStorage.setItem("ielts_pk_legacy_done", "1");
              } catch (e) {}
            }
          } else {
            try {
              localStorage.setItem("ielts_pk_legacy_done", "1");
            } catch (e) {}
          }
        }
      } catch (e) {
        pack.msg = "无法连接语音服务器（预览页里属正常，请在正式网站使用）。";
      }
    };
    const pkStart = async () => {
      if (pack.run || pack.scan) return;
      pack.run = true;
      // 开始下载时，把上一次留下的提示（比如"语音已经删除"）清掉；"正在搬旧语音包"那句要留着
      if (!/^正在把旧语音包/.test(pack.msg)) pack.msg = "";
      pkStop = false;
      pack.fail = 0;
      pack.fi = "";
      try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      } catch (e) {}
      const buf = [];
      let chain = Promise.resolve();
      const flush = (force) => {
        if (buf.length < (force ? 1 : 80)) return chain;
        const part = buf.splice(0);
        chain = chain
          .then(() => window.__idbPut(part))
          .then(() => {
            part.forEach((q) => LOC.add(q[0]));
            pack.done = LOC.size;
            recSave();
            if (pack.done % 400 < 80) pkUsage();
          })
          .catch((e) => {
            pack.fail += part.length;
            if (!pack.fi) pack.fi = "写入 " + ((e && e.name) || "") + " " + ((e && e.message) || "");
            if (/quota/i.test(String((e && e.name) || "") + String((e && e.message) || ""))) {
              pack.msg = "手机存储空间不足，已停止。";
              pkStop = true;
            }
          });
        return chain;
      };
      const need = () => pkIds.filter((i) => !LOC.has(i));
      try {
        const old = await pkLegacy();
        const shards = old.filter((k) => k.indexOf(PKS) === 0);
        /* 1) 从旧的 256 个小缓存搬：搬完一个删一个，省空间 */
        await pkPool(4, shards.length, async (si) => {
          try {
            const c = await caches.open(shards[si]);
            const ks = await c.keys();
            for (const rq of ks) {
              if (pkStop) return;
              const id = rq.url.split("/").pop().replace(".mp3", "");
              if (LOC.has(id)) continue;
              const r = await c.match(rq);
              if (r && r.ok) {
                buf.push([id, await r.arrayBuffer()]);
                await flush();
              }
            }
            if (!pkStop) {
              await flush(true);
              await caches.delete(shards[si]);
            }
          } catch (e) {}
        });
        /* 2) 从最早的单个大缓存搬 */
        if (!pkStop && old.indexOf(PKC) >= 0) {
          try {
            const oc = await caches.open(PKC);
            const t = need();
            await pkPool(16, t.length, async (i) => {
              try {
                const r = await oc.match(PKA + t[i] + ".mp3");
                if (r && r.ok) {
                  buf.push([t[i], await r.arrayBuffer()]);
                  await flush();
                }
              } catch (e) {}
            });
            await flush(true);
            if (!pkStop) await caches.delete(PKC);
          } catch (e) {}
        }
        /* 3) 剩下的联网下载 */
        await flush(true);
        const todo = need();
        await pkPool(24, todo.length, async (i) => {
          const id = todo[i];
          if (LOC.has(id)) return;
          const url = PKA + id + ".mp3";
          try {
            let r = await fetch(url, { cache: "reload" });
            if (!r.ok && r.status !== 404) {
              await new Promise((z) => setTimeout(z, 400));
              r = await fetch(url, { cache: "reload" });
            }
            if (r.ok) {
              buf.push([id, await r.arrayBuffer()]);
              await flush();
            } else {
              pack.fail++;
              if (!pack.fi) pack.fi = id + " HTTP " + r.status;
            }
          } catch (e) {
            pack.fail++;
            if (!pack.fi) pack.fi = id + " " + ((e && e.name) || "") + " " + ((e && e.message) || "");
          }
        });
        await flush(true);
      } catch (e) {
        pack.msg = "下载出错：" + ((e && e.message) || e);
      }
      try {
        if (!pkStop && !pack.fail && LOC.size >= pkIds.length)
          localStorage.setItem("ielts_pk_legacy_done", "1");
      } catch (e) {}
      recSave(true);
      pack.run = false;
      pkUsage();
      if (!pack.msg || /^正在把旧语音包/.test(pack.msg))
        pack.msg = pkStop
          ? "已暂停"
          : pack.fail
            ? "有 " + pack.fail + " 个下载失败（例：" + pack.fi + "），再点一次可重试。"
            : "已全部下载。";
    };
    const pkPause = () => {
      pkStop = true;
    };
    // 删除语音包
    const pkClear = async () => {
      if (!confirm("删除已下载的语音包？")) return;
      pkStop = true;
      pack.del = true; // 按钮变成"正在删除…"，避免重复点
      pack.msg = "正在删除，请稍等…";
      try {
        const finished = await window.__idbDrop(); // 删掉语音，并等浏览器确认
        if (!finished) {
          // 被别的标签页占着：说清楚原因，"已下载"的数字先不清零
          pack.msg = "还没删掉：另一个雅思页面正占着语音包。请把其他雅思页面都关掉，再刷新这一页看看。";
          pack.del = false;
          return;
        }
        for (const k of await pkLegacy()) await caches.delete(k); // 以前老版本存的语音也一起删
      } catch (e) {
        // 没删成功就老实说，"已下载"的数字保持不变
        pack.msg = "没有删除成功（" + ((e && (e.message || e.name)) || "未知原因") + "）。请关掉其他雅思页面，刷新后再试。";
        pack.del = false;
        return;
      }
      LOC.clear(); // 清空"已下载"清单
      try {
        localStorage.removeItem("ielts_pk_legacy_done");
      } catch (e) {}
      recSave(true);
      pack.done = 0;
      pack.del = false;
      pack.msg = "语音已经删除。";
      // 浏览器常常要等网页刷新后，才把硬盘空间还回来。
      // 所以这里每隔一秒重新量一次"本机已用"，量 3 次；还没变小就告诉用户刷新一下
      for (let i = 0; i < 3; i++) {
        await pkUsage();
        if (pack.usedMB < 30) return; // 已经降下来了（剩下的是网页自己的少量数据）
        if (pack.run) return; // 又开始下载了，不用再量
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      if (!pack.run) pack.msg = "语音已经删除。刷新一下网页，占用的空间就会变小；没变小的话，把其他雅思页面也关掉再刷新。";
    };
    try {
      const r0 = recLoad();
      if (r0) r0.forEach((i) => LOC.add(i));
    } catch (e) {} /* 一打开就从本机记录里建好清单，不等联网 */
    setTimeout(pkInit, 300);
    const VER = { n: 326, t: "12-28 16:55" };
    const onl = Vue.reactive(Object.create(null)); // 完全空白的表，原因见文件开头
    const ONLK = "ielts_onl_v1";
    let onlC = {};
    try {
      onlC = JSON.parse(localStorage.getItem(ONLK) || "{}");
    } catch (e) {
      onlC = {};
    }
    const onlSave = () => {
      try {
        const ks = Object.keys(onlC);
        if (ks.length > 400) ks.slice(0, 100).forEach((k) => delete onlC[k]);
        localStorage.setItem(ONLK, JSON.stringify(onlC));
      } catch (e) {}
    };
    const onlZh = Vue.reactive(Object.create(null)); // 完全空白的表，原因见文件开头
    const ZHK = "ielts_onlzh_v1";
    let zhC = {};
    try {
      zhC = JSON.parse(localStorage.getItem(ZHK) || "{}");
    } catch (e) {
      zhC = {};
    }
    const zhLoad = async (words) => {
      for (const x of words) {
        if (onlZh[x] !== undefined) continue;
        if (zhC[x]) {
          onlZh[x] = zhC[x];
          continue;
        }
        const j = await jget(
          "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(x) + "&langpair=en|zh-CN",
        );
        const t = j && j.responseData && j.responseData.translatedText;
        if (t && /[\u4e00-\u9fa5]/.test(t) && t.length <= 14 && !/MYMEMORY|QUERY LENGTH/i.test(t)) {
          onlZh[x] = t;
          zhC[x] = t;
          try {
            const ks = Object.keys(zhC);
            if (ks.length > 1500) ks.slice(0, 300).forEach((k) => delete zhC[k]);
            localStorage.setItem(ZHK, JSON.stringify(zhC));
          } catch (e) {}
        } else onlZh[x] = "";
      }
    };
    const onlSt = Vue.reactive(Object.create(null)); // 完全空白的表，原因见文件开头
    const onlErr = {};
    const jget = async (url) => {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(url, { signal: ctl.signal });
        if (!r.ok) {
          onlErr[url.split("/")[2]] = "HTTP " + r.status;
          return undefined;
        }
        return await r.json();
      } catch (e) {
        onlErr[url.split("/")[2]] =
          e && e.name === "AbortError" ? "超时" : "被浏览器拦截（多半是对方不允许跨站访问 CORS）";
        return undefined;
      } finally {
        clearTimeout(to);
      }
    };
    const onlLoad = async (w) => {
      return; /* 在线接口已停用 */
      if (!w || !/^[a-z][a-z-]*$/.test(w) || onl[w]) return;
      if (onlC[w]) {
        onl[w] = onlC[w];
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const d = dt.value;
      if (!d) return;
      const needSyn = d.groups.reduce((n, g) => n + g.words.length, 0) < 4,
        needEx = false; /* Tatoeba 已停用：接口超时 */
      if (!needSyn && !needEx) return;
      const res = { syn: [], ex: [] };
      onlSt[w] = { syn: needSyn ? "加载中" : "", ex: needEx ? "加载中" : "" };
      const [sj, ej] = await Promise.all([
        needSyn
          ? jget("https://api.datamuse.com/words?rel_syn=" + encodeURIComponent(FORM[w] || w) + "&max=12")
          : null,
        needEx
          ? (async () => {
              const a = await jget(
                "https://api.tatoeba.org/v1/sentences?lang=eng&q=" +
                  encodeURIComponent(w) +
                  "&trans:lang=cmn&showtrans:lang=cmn",
              );
              if (a !== undefined) return a;
              return await jget(
                "https://tatoeba.org/en/api_v0/search?from=eng&to=cmn&trans_filter=limit&orphans=no&unapproved=no&sort=relevance&query=" +
                  encodeURIComponent(w),
              );
            })()
          : null,
      ]);
      onlSt[w] = {
        syn: !needSyn ? "" : sj === undefined ? "接口连不上：" + (onlErr["api.datamuse.com"] || "") : "",
        ex: !needEx
          ? ""
          : ej === undefined
            ? "接口连不上：" + (onlErr["api.tatoeba.org"] || "") + " / " + (onlErr["tatoeba.org"] || "")
            : "",
      };
      if (Array.isArray(sj))
        res.syn = sj
          .map((x) => String(x.word || "").toLowerCase())
          .filter((x) => x && x !== w && x.split(" ").length <= 2 && /^[a-z -]+$/.test(x))
          .slice(0, 10);
      const tl = ej ? (Array.isArray(ej.results) ? ej.results : Array.isArray(ej.data) ? ej.data : []) : [];
      if (tl.length) {
        const re = new RegExp("\\b" + w.replace(/[-]/g, "\\$&") + "[a-z]{0,3}\\b", "i");
        tl.forEach((r) => {
          const s = String(r.text || "").trim();
          const n = s.split(/\s+/).length;
          if (n < 6 || n > 26 || !re.test(s)) return;
          let zh = "";
          (r.translations || []).flat(2).forEach((t) => {
            if (!zh && t && (t.lang === "cmn" || t.language === "cmn") && t.text) zh = t.text;
          });
          if (!zh) return;
          res.ex.push([s.replace(re, (m) => "**" + m + "**"), zh]);
        });
        res.ex = res.ex.slice(0, 5);
      }
      if (needEx && ej !== undefined && !res.ex.length) onlSt[w].ex = "没有合适的句子";
      if (needSyn && sj !== undefined && !res.syn.length) onlSt[w].syn = "";
      if (!res.syn.length && !res.ex.length) return;
      onl[w] = res;
      onlC[w] = res;
      onlSave();
    };
    watch(
      detailW,
      (w) => {
        if (w) Vue.nextTick(() => onlLoad(w));
      },
      { immediate: true },
    );
    watch(
      () => (onl[detailW.value] || { syn: [] }).syn,
      (s) => {
        const need = (s || []).filter((x) => !brief(x).zh);
        if (need.length) zhLoad(need);
      },
      { immediate: true, deep: true },
    );
    const onlSyn = computed(() => {
      const o = onl[detailW.value],
        d = dt.value;
      if (!o || !d) return [];
      const have = new Set();
      d.groups.forEach((g) => g.words.forEach((x) => have.add(x.w)));
      return o.syn
        .filter((x) => !have.has(x))
        .map((x) => {
          const b = brief(x);
          if (!b.zh && onlZh[x]) return Object.assign({}, b, { zh: onlZh[x] });
          return b;
        });
    });
    const onlMsg = computed(() => {
      const s = onlSt[detailW.value],
        o = onl[detailW.value];
      if (!s) return "";
      const a = [];
      if (s.syn && !(o && o.syn.length)) a.push("在线同义词（Datamuse）：" + s.syn);
      return a.join("；");
    });
    const exAll = computed(() => {
      const d = dt.value;
      if (!d) return [];
      const out = d.ex.slice(),
        o = onl[detailW.value];
      if (o && out.length < 5) {
        const seen = new Set(out.map((e) => e.s.replace(/\*\*/g, "")));
        o.ex.forEach((x) => {
          if (out.length < 5 && !seen.has(x[0].replace(/\*\*/g, ""))) {
            seen.add(x[0].replace(/\*\*/g, ""));
            out.push({ s: x[0], t: x[1], src: "Tatoeba", online: true });
          }
        });
      }
      return out;
    });

    /* 单词详情里的例句：默认只显示第一条，点"再看 N 条例句"才全部展开 */
    const exOpen = ref(false); // 现在有没有展开
    // 页面上真正显示的例句：展开了就是全部，没展开就只取第一条（slice(0, 1) = 从第 0 条开始取，取到第 1 条之前）
    const exShown = computed(() => (exOpen.value ? exAll.value : exAll.value.slice(0, 1)));
    // 换到另一个单词时自动收起，不然上一个词展开过，下一个词也会是展开的
    watch(detailW, () => {
      exOpen.value = false;
    });

    const dstack = ref([]);
    let origin = null;
    const artLoaded = ref(view.value === "art");
    let artSel = null;
    watch(
      view,
      (v) => {
        if (v === "art") {
          artLoaded.value = true;
          const s = artSel;
          artSel = null;
          if (!(s && s.idx === artIdx.value)) {
            document.querySelectorAll("article .st.sel").forEach((x) => {
              x.classList.remove("sel");
              x.querySelectorAll(".zi,.play,.sp").forEach((n) => n.remove());
            });
          }
          if (s && s.idx === artIdx.value) {
            const st = document.querySelector('article .st[data-i="' + s.i + '"]'),
              P = document.querySelector("article p");
            if (st && P && !st.classList.contains("sel")) {
              const w = st.querySelector(".wd");
              if (w) showSent(w, P);
            }
            void document.body.offsetHeight;
            window.scrollTo(0, s.y);
            requestAnimationFrame(() => {
              if (Math.abs(window.scrollY - s.y) > 2) window.scrollTo(0, s.y);
            });
          }
        } else if (v !== "detail") artSel = null;
      },
      { flush: "post" },
    );
    const openDetail = (w) => {
      if (!w) return;
      w = w.toLowerCase();
      if (!DICT[w] && FORM[w]) w = FORM[w];
      tip.value = null;
      if (view.value === "art") {
        const s = document.querySelector("article .st.sel");
        artSel = s ? { idx: artIdx.value, i: s.dataset.i, y: window.scrollY } : null;
      }
      if (view.value !== "detail") {
        origin = { view: view.value, y: window.scrollY };
        dstack.value = [w];
      } else if (dstack.value[dstack.value.length - 1] !== w) dstack.value = dstack.value.concat(w);
      detailW.value = w;
      view.value = "detail";
      window.scrollTo({ top: 0 });
    };
    const jumpTo = (i) => {
      const steps = dstack.value.length - 1 - i;
      if (steps <= 0) return;
      if (histN() >= steps) {
        try {
          tip.value = null;
          history.go(-steps);
          return;
        } catch (e) {}
      }
      dstack.value = dstack.value.slice(0, i + 1);
      detailW.value = dstack.value[i];
      tip.value = null;
      window.scrollTo({ top: 0 });
    };
    const speakAcc = (w, acc) => {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      playing.value = "";
      const u = new SpeechSynthesisUtterance(w);
      u.lang = "en-GB";
      /* 只有英音 */ const v = pick(u.lang);
      if (v) u.voice = v;
      u.rate = 0.92;
      speechSynthesis.speak(u);
    };
    window.__ielts.buildDetail = buildDetail;
    window.__ielts.openDetail = openDetail;
    const LCATS = ["全部", "重点"].concat(Array.from(new Set(LK.map((r) => r[0]))));
    const lcatN = {};
    LCATS.forEach((c) => {
      lcatN[c] = c === "全部" ? LK.length : c === "重点" ? KL.size : LK.filter((r) => r[0] === c).length;
    });
    const lcat = ref("全部");
    const tcur = ref(null);
    const tprev = computed(() => {
      const i = TP.indexOf(tcur.value);
      return i > 0 ? TP[i - 1] : null;
    });
    const tnext = computed(() => {
      const i = TP.indexOf(tcur.value);
      return i >= 0 && i < TP.length - 1 ? TP[i + 1] : null;
    });
    const openT = (t) => {
      tcur.value = t;
      view.value = "tdet";
      window.scrollTo({ top: 0 });
    };
    const bh = (s) => String(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

    const PCATS = ["全部", "重点"].concat(Array.from(new Set(PH.map((r) => r[0]))));
    const pcatN = {};
    PCATS.forEach((c) => {
      pcatN[c] = c === "全部" ? PH.length : c === "重点" ? KP.size : PH.filter((r) => r[0] === c).length;
    });
    const pcat = ref("全部");
    const plistAll = computed(() =>
      PH.filter(
        (r, ri) =>
          (pcat.value === "全部" || (pcat.value === "重点" ? KP.has(ri) : r[0] === pcat.value)) &&
          (!q.value || (r[2] + r[3]).toLowerCase().includes(q.value.toLowerCase())),
      ),
    );
    const plist = computed(() => plistAll.value.slice(pgs.value.phr * 10, pgs.value.phr * 10 + 10));
    watch([pcat, q], () => {
      if (view.value === "phr") {
        tip.value = null;
        window.scrollTo({ top: 0 });
      }
    });
    const FQ = { 3: "非常常用", 2: "经常用", 1: "偶尔用", 0: "几乎不用" };
    const RL = { s: "主语", v: "谓语", o: "宾语", c: "补语", a: "状语", m: "修饰", n: "" };
    const gpart = ref(""),
      gfq = ref(-1),
      gcur = ref(null);
    /* ===== 不规则动词表（语法与时态 → 第三个模块）=====
       每行：[原形, 过去式, 过去分词, 中文, 常用(1=常用), 能否被动(1=及物、有被动；0=不及物、没有被动), 备注, 变形规律]
       变形规律：AAA=三形相同(put-put-put)；ABB=过去式和过去分词相同(buy-bought-bought)；ABC=三形都不同(eat-ate-eaten)；ABA=原形和过去分词相同(come-came-come)。
       "a / b" 表示两种写法都对（左边更常见，英式在前）。 */
    /* IRV 这张表在 js/data/17-app-tables.js 里 */
    const irq = ref(""),
      irc = ref(false),
      irp = ref("all"); // 搜索词 / 只看常用 / 按变形规律筛选
    const IRP = {
      all: "不限规律",
      AAA: "三形相同",
      ABB: "过去式 = 过去分词",
      ABC: "三形都不同",
      ABA: "原形 = 过去分词",
    };
    // 筛选后的列表：常用的排前面，然后按字母
    const irl = computed(() => {
      const k = irq.value.trim().toLowerCase();
      return IRV.filter(
        (r) =>
          (!irc.value || r[4]) &&
          (irp.value === "all" || r[7] === irp.value) &&
          (!k ||
            r[0].includes(k) ||
            r[1].toLowerCase().includes(k) ||
            r[2].toLowerCase().includes(k) ||
            r[3].includes(k)),
      ).sort((a, b) => b[4] - a[4] || a[0].localeCompare(b[0]));
    });
    const irN = (pt) => IRV.filter((r) => (!irc.value || r[4]) && (pt === "all" || r[7] === pt)).length; // 每个规律按钮后面的数量
    // 分页：和同义词页一样每页 10 个；irlP = 当前页要显示的那 10 个
    const irPages = computed(() => Math.max(1, Math.ceil(irl.value.length / 10)));
    const irlP = computed(() => irl.value.slice(pgs.value.irr * 10, pgs.value.irr * 10 + 10));
    const irPass = (r) => "be " + r[2].split(" / ")[0]; // 被动 = be + 过去分词（取最常见的那种写法）
    const gall = computed(() => GR.filter((g) => g.p === gpart.value));
    const glist = computed(() => gall.value.filter((g) => gfq.value < 0 || g.f === gfq.value));
    const gprev = computed(() => {
      const i = gall.value.indexOf(gcur.value);
      return i > 0 ? gall.value[i - 1] : null;
    });
    const gnext = computed(() => {
      const i = gall.value.indexOf(gcur.value);
      return i >= 0 && i < gall.value.length - 1 ? gall.value[i + 1] : null;
    });
    const openG = (g) => {
      gcur.value = g;
      tip.value = null;
      view.value = "gdet";
      window.scrollTo({ top: 0 });
    };
    watch([gpart, gfq], () => {
      if (view.value === "gram") window.scrollTo({ top: 0 });
    });
    const tlSvg = (tl) => {
      const X = (t) => (14 + t * 3.12).toFixed(1);
      let s =
        '<svg viewBox="0 0 340 96"><line class="ax" x1="14" y1="52" x2="326" y2="52"/><line class="nw" x1="170" y1="28" x2="170" y2="76"/><text x="170" y="20" text-anchor="middle">现在</text><text x="14" y="92">过去</text><text x="326" y="92" text-anchor="end">将来</text>';
      tl.forEach((it) => {
        const k = it[0];
        if (k === "dots")
          it.slice(1).forEach((v) => {
            s += '<circle class="d0" cx="' + X(v) + '" cy="52" r="5"/>';
          });
        else if (k === "dot") {
          s += '<circle class="d1" cx="' + X(it[1]) + '" cy="52" r="8"/>';
          if (it[2]) s += '<text x="' + X(it[1]) + '" y="36" text-anchor="middle">' + it[2] + "</text>";
        } else if (k === "bar") {
          s += '<line class="b1" x1="' + X(it[1]) + '" y1="52" x2="' + X(it[2]) + '" y2="52"/>';
          if (it[3])
            s += '<text x="' + X((it[1] + it[2]) / 2) + '" y="78" text-anchor="middle">' + it[3] + "</text>";
        } else if (k === "arrow") {
          const x2 = +X(it[2]);
          s +=
            '<line class="b2" x1="' +
            X(it[1]) +
            '" y1="52" x2="' +
            (x2 - 8) +
            '" y2="52"/><polygon class="ah" points="' +
            x2 +
            ",52 " +
            (x2 - 10) +
            ",46 " +
            (x2 - 10) +
            ',58"/>';
          if (it[3])
            s += '<text x="' + X((it[1] + it[2]) / 2) + '" y="78" text-anchor="middle">' + it[3] + "</text>";
        }
      });
      return s + "</svg>";
    };

    const llistAll = computed(() =>
      LK.filter(
        (r, ri) =>
          (lcat.value === "全部" || (lcat.value === "重点" ? KL.has(ri) : r[0] === lcat.value)) &&
          (!q.value || (r[2] + r[3]).toLowerCase().includes(q.value.toLowerCase())),
      ),
    );
    const llist = computed(() => llistAll.value.slice(pgs.value.link * 10, pgs.value.link * 10 + 10));
    watch([lcat, q], () => {
      if (view.value === "link") {
        tip.value = null;
        window.scrollTo({ top: 0 });
      }
    });

    /* ===== 记住"上次看到哪里" =====
       同义词（syn）、短语（phr）、连接词（link）三个列表页，各自记住"选的标签"和"第几页"，下次进来直接回到那里。

         进入列表页 → 刷新：问后端上次停在哪里 GET /page-state
              ↓
         换标签、翻页、重置 → 只在网页里变，不请求后端
              ↓
         离开列表页 → 保存：告诉后端这次停在哪里 PUT /page-state/syn

       规则就这两条：离开就保存，进入就刷新。去哪个页面都一样，点进单词详情也算离开。
       浏览器里也存一份，有两个用处：没登录也能用；而且一进来就有，不用等网络。 */

    // 每个模块的"标签"变量，和它有哪些标签、每个标签有几条。写成一张表，下面的代码三个模块就能共用
    const LISTS = {
      syn: { tag: cat, tags: CATS, counts: catN },
      phr: { tag: pcat, tags: PCATS, counts: pcatN },
      link: { tag: lcat, tags: LCATS, counts: lcatN },
    };
    const LIST_NAMES = Object.keys(LISTS); // ["syn", "phr", "link"]
    const DEFAULT_TAG = "全部";
    const PLACE_KEY = "ielts_places"; // 存在浏览器里时用的名字

    // 三个模块现在的位置。pageNo 从 0 开始数：0 = 第 1 页
    const places = Vue.reactive({
      syn: { tag: DEFAULT_TAG, pageNo: 0 },
      phr: { tag: DEFAULT_TAG, pageNo: 0 },
      link: { tag: DEFAULT_TAG, pageNo: 0 },
    });

    // 把某个模块切换到指定的位置（恢复上次的位置、重置时用）
    const showPlace = (name, tag, pageNo) => {
      const list = LISTS[name];
      // 标签可能已经不存在了（以后词库改了分类名），那就退回"全部、第 1 页"
      const isKnownTag = list.tags.includes(tag);
      const safeTag = isKnownTag ? tag : DEFAULT_TAG;
      // 页码也可能超出范围（词变少了），最多停在最后一页
      const lastPage = Math.max(0, Math.ceil(list.counts[safeTag] / 10) - 1);
      const safePage = isKnownTag && Number.isInteger(pageNo) ? Math.min(Math.max(0, pageNo), lastPage) : 0;
      // 先写 places，再改页面上的变量：下面的 watch 看到两边一样，就知道这不是用户在操作，不会重复保存
      places[name].tag = safeTag;
      places[name].pageNo = safePage;
      list.tag.value = safeTag;
      pgs.value[name] = safePage;
    };

    // 存一份到浏览器。放在 try 里：无痕模式下浏览器可能不让存，存不了就算了，不影响使用
    const savePlacesLocally = () => {
      try {
        localStorage.setItem(PLACE_KEY, JSON.stringify(places));
      } catch (e) {}
    };

    // 每个模块最近一次保存的结果：完成后是 true（存成功了）或 false（没存成功）。进入页面时要先等它
    const lastSave = {
      syn: Promise.resolve(true),
      phr: Promise.resolve(true),
      link: Promise.resolve(true),
    };

    // 离开时：把某个模块的位置存到后端
    const savePlace = (name) => {
      if (!favOn || !authUser.value) return; // 没登录：只存在浏览器里
      lastSave[name] = authFetch("/page-state/" + name, {
        method: "PUT",
        body: JSON.stringify({ tag: places[name].tag, pageNo: places[name].pageNo }),
        keepalive: true, // 告诉浏览器：就算网页关掉了，也把这次请求发完
      }).then((response) => Boolean(response && response.ok));
    };

    // 用户换了标签或翻了页：只记在网页和浏览器里，等离开页面时再告诉后端
    const rememberPlace = (name, tag, pageNo) => {
      if (places[name].tag === tag && places[name].pageNo === pageNo) return; // 没有变化
      places[name].tag = tag;
      places[name].pageNo = pageNo;
      savePlacesLocally();
    };

    // 盯着三个模块各自的标签和页码。每个模块分开盯，所以换同义词的标签，不会影响短语和连接词的页码
    LIST_NAMES.forEach((name) => {
      // 换了标签：从第 1 页开始看
      watch(LISTS[name].tag, (tag) => {
        if (tag === places[name].tag) return; // 是 showPlace 改的，不是用户点的
        pgs.value[name] = 0;
        rememberPlace(name, tag, 0);
      });
      // 翻了页。正在搜索时不记：搜索结果的第 3 页，和标签的第 3 页不是一回事
      watch(
        () => pgs.value[name],
        (pageNo) => {
          if (!q.value) rememberPlace(name, LISTS[name].tag.value, pageNo);
        },
      );
    });

    // 搜索框：输入文字后从搜索结果的第 1 页看起；清空后回到搜索之前的那一页
    watch(q, (text) => {
      LIST_NAMES.forEach((name) => {
        pgs.value[name] = text ? 0 : places[name].pageNo;
      });
    });

    // 重置：回到"全部、第 1 页"。和翻页一样，离开页面时才告诉后端
    const resetPlace = (name) => {
      showPlace(name, DEFAULT_TAG, 0);
      savePlacesLocally();
    };
    // 已经是"全部、第 1 页"了，重置按钮就变灰，不用点
    const isPlaceDefault = (name) => LISTS[name].tag.value === DEFAULT_TAG && pgs.value[name] === 0;

    // 进入时：问后端上次停在哪里（以后端的为准，因为可能刚在别的设备上看过）
    const loadPlace = async (name) => {
      if (!favOn || !authUser.value) return; // 没登录：用浏览器里存的那份
      // 刚离开又马上回来时，上一次保存可能还在路上。等它到了再问，不然问到的是旧位置。
      // 如果那次没存成功，后端的就是旧的，保持现在的位置不动
      if (!(await lastSave[name])) return;
      const before = places[name].tag + places[name].pageNo; // 记下发问那一刻的位置
      const response = await authFetch("/page-state");
      if (!authUser.value || !response || !response.ok) return; // 问不到就保持现在的样子
      const rows = await response.json(); // 例如 [{ module: "syn", tag: "重点", pageNo: 4 }]
      const row = rows.find((item) => item.module === name);
      // 等回复的这一会儿，用户已经自己翻页了，就不要把他拉回去
      if (!row || before !== places[name].tag + places[name].pageNo) return;
      showPlace(name, row.tag, row.pageNo);
      savePlacesLocally();
    };
    // 刚登录好（或刚打开网站恢复登录）时用：人正好停在某个列表页，才需要问
    const loadPlaceIfOpen = () => {
      if (LISTS[view.value]) loadPlace(view.value);
    };

    // 打开网站时，先用浏览器里存的那份，马上就能显示，不用等后端
    try {
      const saved = JSON.parse(localStorage.getItem(PLACE_KEY) || "{}");
      LIST_NAMES.forEach((name) => {
        if (saved[name]) showPlace(name, saved[name].tag, saved[name].pageNo);
      });
    } catch (e) {} // 存的内容坏了就当没有

    // 切换页面时：离开的是列表页就保存，进入的是列表页就刷新
    watch(view, (newView, oldView) => {
      if (LISTS[oldView]) savePlace(oldView);
      if (LISTS[newView]) loadPlace(newView);
    });
    // 切到别的 App、别的标签页，或者关掉网页，也是离开：保存正在看的这个列表页
    const saveIfOpen = () => {
      if (LISTS[view.value]) savePlace(view.value);
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveIfOpen();
    });

    watch([irq, irc, irp], () => {
      pgs.value.irr = 0;
    }); // 不规则动词：换了搜索词或筛选条件，回到第 1 页
    watch(
      pgs,
      () => {
        // 只在有页码的这几个页面里才滚回顶部（gram 里有不规则动词表）
        if (!LISTS[view.value] && view.value !== "gram") return;
        tip.value = null;
        window.scrollTo({ top: 0 });
      },
      { deep: true },
    );
    // ---- hash router: browser back/forward, deep links
    const routeHash = computed(() => {
      const v = view.value;
      if (v === "home") return "";
      if (v === "cat") return "cat/" + topicCat.value;
      if (v === "art") return "art/" + artIdx.value;
      if (v === "detail") return "d/" + dstack.value.map(encodeURIComponent).join("/");
      if (v === "gram") return "gram" + (gpart.value ? "/" + gpart.value : "");
      if (v === "gdet") return "g/" + GR.indexOf(Vue.toRaw(gcur.value));
      if (v === "tdet") return "t/" + TP.indexOf(Vue.toRaw(tcur.value));
      if (v === "pdet") return "p/" + encodeURIComponent(pcur.value ? pcur.value[2] : "");
      return v;
    });
    const applyHash = (hs) => {
      const parts = String(hs || "")
        .replace(/^#\/?/, "")
        .split("/")
        .filter((x) => x !== "");
      const a = parts[0] || "home";
      tip.value = null;
      if (a !== "d") dstack.value = [];
      if (["syn", "topics", "link", "phr", "tips", "fav", "review"].includes(a)) view.value = a;
      else if (a === "cat" && ACATS[+parts[1]]) {
        topicCat.value = +parts[1];
        view.value = "cat";
      } else if (a === "art" && ART[+parts[1]]) {
        artIdx.value = +parts[1];
        topicCat.value = ART[+parts[1]][5];
        view.value = "art";
      } else if (a === "d" && parts[1]) {
        let ws = [];
        try {
          ws = parts.slice(1).map(decodeURIComponent);
        } catch (e) {
          ws = [parts[1]];
        }
        dstack.value = ws;
        detailW.value = ws[ws.length - 1];
        if (!origin) origin = { view: "home", y: 0 };
        view.value = "detail";
      } else if (a === "gram") {
        gpart.value = parts[1] || "";
        gfq.value = -1;
        view.value = "gram";
      } else if (a === "g" && GR[+parts[1]]) {
        gcur.value = GR[+parts[1]];
        gpart.value = gcur.value.p;
        view.value = "gdet";
      } else if (a === "t" && TP[+parts[1]]) {
        tcur.value = TP[+parts[1]];
        view.value = "tdet";
      } else if (a === "p" && parts[1] && phrRow(decodeURIComponent(parts[1]))) {
        pcur.value = phrRow(decodeURIComponent(parts[1]));
        view.value = "pdet";
      } else view.value = "home";
    };
    const EP = Math.random().toString(36).slice(2);
    const histN = () => {
      const s = history.state;
      return s && s.ep === EP && typeof s.n === "number" ? s.n : 0;
    };
    let replaceNext = false,
      pendingHome = false,
      homeT = 0;
    try {
      history.scrollRestoration = "manual";
    } catch (e) {} // 滚动位置由我们自己记和恢复，不让浏览器自己乱恢复
    const scrollMap = {};
    let lastHash = "";
    try {
      if (location.hash && location.hash.length > 2) applyHash(location.hash);
      lastHash = routeHash.value;
      history.replaceState({ n: 0, ep: EP }, "", "#/" + lastHash);
    } catch (e) {}
    watch(routeHash, (h2) => {
      if (h2 === lastHash) return;
      lastHash = h2;
      try {
        if (replaceNext) {
          replaceNext = false;
          history.replaceState({ n: histN(), ep: EP }, "", "#/" + h2);
        } else history.pushState({ n: histN() + 1, ep: EP }, "", "#/" + h2);
      } catch (e) {}
    });
    addEventListener(
      "scroll",
      () => {
        scrollMap[lastHash] = window.scrollY;
      },
      { passive: true },
    );
    addEventListener("popstate", () => {
      try {
        if (pendingHome) {
          pendingHome = false;
          clearTimeout(homeT);
          history.replaceState({ n: 0, ep: EP }, "", "#/");
          applyHash("#/");
          lastHash = routeHash.value;
          window.scrollTo({ top: 0 });
          return;
        }
        const s = history.state;
        if (s && s.ep !== EP) {
          const u = location.href;
          history.back();
          setTimeout(() => {
            if (location.href === u) {
              applyHash("#/");
              lastHash = routeHash.value;
              history.replaceState({ n: 0, ep: EP }, "", "#/");
            }
          }, 400);
          return;
        }
        applyHash(location.hash);
        lastHash = routeHash.value;
        if (!s) history.replaceState({ n: 0, ep: EP }, "", "#/" + lastHash);
        const y = scrollMap[lastHash] || 0;
        [60, 250, 600].forEach((d) =>
          setTimeout(() => {
            if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y });
          }, d),
        );
      } catch (e) {}
    }); // 返回后把滚动位置放回原处；页面渲染慢时多试两次，保证落在原来的位置
    const co = Vue.reactive({ syn: false, phr: false, link: false });
    let backLock = 0;
    const goBack = () => {
      const nowT = Date.now();
      if (nowT - backLock < 180) return;
      backLock = nowT;
      const before = routeHash.value;
      const up = () => {
        replaceNext = true;
        back();
        Vue.nextTick(() => {
          replaceNext = false;
        });
      };
      if (histN() > 0) {
        try {
          history.back();
          setTimeout(() => {
            if (routeHash.value === before) up();
          }, 320);
          return;
        } catch (e) {}
      }
      up();
    };
    const goHome = () => {
      tip.value = null;
      const n = histN();
      dstack.value = [];
      origin = null;
      gpart.value = "";
      q.value = "";
      lastHash = "";
      view.value = "home";
      window.scrollTo({ top: 0 });
      if (n > 0) {
        pendingHome = true;
        try {
          history.go(-n);
        } catch (e) {
          pendingHome = false;
        }
        clearTimeout(homeT);
        homeT = setTimeout(() => {
          if (pendingHome) {
            pendingHome = false;
            try {
              history.replaceState({ n: 0, ep: EP }, "", "#/");
            } catch (e) {}
          }
        }, 500);
      } else {
        try {
          history.replaceState({ n: 0, ep: EP }, "", "#/");
        } catch (e) {}
      }
    };
    return {
      techOpen,
      userCount,
      netShow,
      SKINS,
      LEAVES,
      skin,
      skinName,
      skinOpen,
      applySkin,
      FPS,
      favPage,
      favPages,
      favPageC,
      pagedFav,
      loopWord,
      toggleLoop,
      expBusy,
      expMsg,
      expStop,
      exportVideo,
      exportCat,
      artVideo,
      vidOpen,
      loginOn,
      loginOpen,
      authUser,
      loginMsg,
      verifyMsg,
      openLogin,
      doLogout,
      artLoaded,
      artPh,
      artProg,
      VER,
      onlSyn,
      exAll,
      exOpen,
      exShown,
      onlMsg,
      co,
      goBack,
      goHome,
      pack,
      pkOpen,
      pkStart,
      pkPause,
      pkClear,
      exCh,
      pgs,
      resetPlace,
      isPlaceDefault,
      pgOf,
      listAll,
      plistAll,
      llistAll,
      stHtml,
      artClick,
      artDbl,
      artDown,
      artMove,
      lpCancel,
      trHtml,
      artBlocks,
      sq,
      sugs,
      pickS,
      artPairs,
      TP,
      tcur,
      tprev,
      tnext,
      openT,
      bh,
      PH,
      GR,
      PCATS,
      pcatN,
      pcat,
      plist,
      FQ,
      RL,
      gpart,
      gfq,
      gcur,
      gall,
      IRV,
      irq,
      irc,
      irp,
      IRP,
      irl,
      irlP,
      irPages,
      irN,
      irPass,
      glist,
      gprev,
      gnext,
      openG,
      tlSvg,
      artPhrases,
      ACATS,
      topicCat,
      showTr,
      openCat,
      catArts,
      prevArt,
      nextArt,
      bandOf,
      wordCount,
      artKeys,
      LK,
      LCATS,
      lcatN,
      lcat,
      llist,
      hideTip,
      keepTip,
      dstack,
      jumpTo,
      favs,
      favOn,
      favState,
      FKN,
      wk,
      kindOf,
      phrRow,
      phrKey,
      openPhr,
      favErr,
      favToast,
      loadFavs,
      favTab,
      favHide,
      isMeaningHidden,
      // ↓ 复习本用到的
      moveToReview,
      reviewTab,
      reviewCount,
      reviewDeck,
      lastFinished,
      undoFinish,
      swipe,
      swipeStart,
      skipCard,
      learnCard,
      blockClickAfterDrag,
      cardStyle,
      stampStyle,
      // ↑ 复习本用到的
      toggleMeaning,
      toggleHide,
      favList,
      favN,
      isFav,
      toggleFav,
      pcur,
      favMeaning,
      openFav,
      detailW,
      dt,
      openDetail,
      speakAcc,
      sHtml,
      catN,
      tipPos,
      clickSay,
      cat,
      CATS,
      speakWord,
      speakPh,
      tipIpa,
      tip,
      showTip,
      wrap,
      playing,
      NU,
      cur,
      pickSyn,
      isImp,
      pickHead,
      EX,
      exHtml,
      sayText,
      ipa,
      say,
      lang,
      view,
      artIdx,
      quiz,
      q,
      shown,
      T,
      list,
      title,
      articleHtml,
      go,
      openArt,
      back,
      toggleQuiz,
      SYN,
      ART,
    };
  },
}).mount("#app");
(function () {
  const h = document.querySelector("header");
  if (!h) return;
  const f = () => document.documentElement.style.setProperty("--hh", h.offsetHeight + "px");
  f();
  addEventListener("resize", f);
  if (window.ResizeObserver) new ResizeObserver(f).observe(h);
})();
