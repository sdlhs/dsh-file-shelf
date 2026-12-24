// dsh-file-shelf 客户端半：左侧栏「中转站」卡片（按会话分抽屉）
// 与 dsh-cost-meter 相同的加载器约定：window.__ModuleLoader__.load({id, factory})
window.__ModuleLoader__.load({
  id: "dsh-file-shelf",
  factory: function (require) {
    var React = require("react");
    var h = React.createElement;

    var C = {
      cardFg: "#3f4650",
      cardBg: "#f7f8fa",
      cardBgHover: "#eef3fa",
      line: "#e6e8ec",
      head: "#8a919b",
      name: "#1f5fb0",
      meta: "#a7aeb7",
      dim: "#9aa1ab",
      rowHover: "#f4f8fe",
      link: "#1f5fb0",
      btnFg: "#3f4650",
      btnBg: "#f7f8fa",
    };

    var S = {
      card: {
        display: "flex", alignItems: "center", gap: 8, cursor: "pointer",
        padding: "8px 10px", margin: "4px 0", borderRadius: 8, width: "100%", boxSizing: "border-box",
        fontSize: 13, color: C.cardFg, background: C.cardBg,
        border: "1px solid " + C.line,
      },
      title: { flex: 1, color: C.cardFg, fontWeight: 500 },
      count: { fontSize: 12, color: "#6b7280", opacity: 0.8 },
      caret: { fontSize: 10, color: "#9aa1ab" },
      body: {
        margin: "0 0 8px", padding: "8px 10px", borderRadius: 8, width: "100%", boxSizing: "border-box",
        border: "1px solid " + C.line, background: "#ffffff",
        boxShadow: "0 2px 10px rgba(31,37,46,0.06)",
        maxHeight: 360, overflowY: "auto", fontSize: 12.5, color: "#2b3138",
      },
      head: { display: "flex", alignItems: "center", gap: 6, marginBottom: 6, color: C.head, fontSize: 11.5 },
      sess: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: C.head },
      group: { margin: "8px 0 3px", color: C.head, fontSize: 11, letterSpacing: "0.02em" },
      row: { display: "flex", alignItems: "center", gap: 6, padding: "5px 6px", borderRadius: 6 },
      name: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "pointer", color: C.name },
      meta: { flex: "0 0 auto", maxWidth: "42%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: C.meta, fontSize: 11 },
      x: { border: "none", background: "transparent", cursor: "pointer", color: "#c2c8d0", fontSize: 12, padding: "0 2px" },
      link: { border: "none", background: "transparent", cursor: "pointer", fontSize: 11.5, color: C.link, padding: 0 },
      empty: { color: C.dim, padding: "6px", lineHeight: 1.7, fontSize: 12 },
      bar: { display: "flex", gap: 6, marginTop: 10 },
      btn: { flex: 1, padding: "5px 6px", borderRadius: 6, cursor: "pointer", fontSize: 12, border: "1px solid #e2e5ea", background: C.btnBg, color: C.btnFg },
    };

    function hover(el, on) {
      el.addEventListener("mouseenter", function () { el.style.background = on; });
      el.addEventListener("mouseleave", function () { el.style.background = "transparent"; });
      return el;
    }

    function baseName(p) {
      var s = String(p || "");
      var i = Math.max(s.lastIndexOf("\\"), s.lastIndexOf("/"));
      return i >= 0 ? s.slice(i + 1) || s : s;
    }

    function dirTail(p) {
      var s = String(p || "");
      var i = Math.max(s.lastIndexOf("\\"), s.lastIndexOf("/"));
      var d = i > 0 ? s.slice(0, i) : "";
      var j = Math.max(d.lastIndexOf("\\"), d.lastIndexOf("/"));
      return j >= 0 ? d.slice(j + 1) : d;
    }

    function extOf(p) {
      var b = baseName(p);
      var k = b.lastIndexOf(".");
      return k >= 0 ? b.slice(k + 1).toLowerCase() : "";
    }

    // Electron 32 起，<input type="file"> 拿到的 File 上已经**没有** .path 了
    // （非标准属性被移除，官方替代是 webUtils.getPathForFile）。桌面版 shell 在
    // preload 里装了 window.__DSH_HOST_PATHS__.pathFor(file)，这是唯一正规通道。
    // 拿不到绝对路径时宁可报错，也绝不能退回 file.name —— 只存文件名会让条目
    // "看起来在架子上"，实际永远打不开（会去 profile 目录里找）。
    function hostPath(file) {
      try {
        var b = globalThis.__DSH_HOST_PATHS__;
        if (b && typeof b.pathFor === "function") {
          var p = b.pathFor(file);
          if (p) return String(p);
        }
      } catch (e) {}
      try {
        if (file && typeof file.path === "string" && file.path) return file.path;
      } catch (e) {}
      return "";
    }

    function isAbsolutePath(p) {
      var s = String(p || "");
      return /^[A-Za-z]:[\\/]/.test(s) || s.slice(0, 2) === "\\\\" || s.charAt(0) === "/";
    }

    // 当前会话名：DSH 把 document.title 设成 "<会话名> — <产品名>"
    function currentSession() {
      var t = "";
      try { t = String(document.title || ""); } catch (e) { t = ""; }
      var cut = t.indexOf(" — ");
      var name = (cut > 0 ? t.slice(0, cut) : t).trim();
      return name || "默认";
    }

    // 页面的 origin 是 dsh-app://app/，相对路径会被解析到那个 origin 上 → 必须用绝对地址
    var BASE = "http://127.0.0.1:19387";

    function httpCall(name, arg) {
      var url = BASE + "/plugins/dsh-file-shelf/" + name;
      var opts = { method: name === "list" ? "GET" : "POST" };
      if (opts.method === "POST") {
        opts.headers = { "content-type": "application/json" };
        opts.body = JSON.stringify(arg || {});
      }
      return fetch(url, opts).then(function (r) {
        // 宿主半失败时带 {ok:false,error:"..."}，把这条中文原因透出去，
        // 别再只丢一个 "http-400" 给用户猜
        return r.json().then(function (b) { return b; }, function () { return {}; }).then(function (b) {
          if (!r.ok) {
            var e = new Error((b && b.error) || ("http-" + r.status));
            e.status = r.status;
            e.body = b;
            throw e;
          }
          return b;
        });
      });
    }

    // 模块级缓存：卡片被重新挂载/刷新时先用上次的结果渲染，避免"空抽屉闪一下"
    var CACHE = { data: { items: [] }, at: 0 };
    // 卡片与「＋中转站」按钮是两个独立挂载的组件；按钮加完条目得能通知卡片刷新，
    // 否则折叠态的数量会一直是旧的。
    var PING = [];
    function notifyShelf() {
      for (var i = 0; i < PING.length; i++) {
        try { PING[i](); } catch (e) {}
      }
    }

    function ShelfCard() {
      var st = React.useState({ open: false, data: CACHE.data, err: "" });
      var s = st[0], set = st[1];

      function patch(o2) { set(function (o) { return Object.assign({}, o, o2); }); }

      function load() {
        if (CACHE.at) patch({ data: CACHE.data });
        httpCall("list")
          .then(function (d) {
            CACHE.data = d && Array.isArray(d.items) ? d : { items: [] };
            CACHE.at = Date.now();
            patch({ data: CACHE.data, err: "" });
          })
          .catch(function (e) {
            patch({ err: "读取失败：" + (e && e.message ? e.message : e) + "（宿主半未加载？重启 DSH 后再试）" });
          });
      }

      // 挂载时无条件拉一次：卡片折叠态也要显示正确数量。
      // 以前只在展开时才 load()，于是折叠着的时候永远显示「0 个」，展开才变 2。
      React.useEffect(function () {
        load();
        function onPing() { load(); }
        PING.push(onPing);
        return function () {
          var i = PING.indexOf(onPing);
          if (i >= 0) PING.splice(i, 1);
        };
      }, []);

      React.useEffect(function () {
        if (s.open) load();
      }, [s.open]);

      var items = (s.data && s.data.items) || [];

      function onOpen(p) {
        httpCall("open", { path: p }).catch(function (e) {
          var why = (e && e.message) || "未知错误";
          try { navigator.clipboard.writeText(p); } catch (err) {}
          window.alert("打不开：" + why + "\n\n路径已复制：\n" + p);
        });
      }

      function onReveal(p) {
        httpCall("reveal", { path: p }).catch(function (e) {
          var why = (e && e.message) || "未知错误";
          try { navigator.clipboard.writeText(p); } catch (err) {}
          window.alert("打不开文件夹：" + why + "\n\n路径已复制：\n" + p);
        });
      }

      function onDel(p) {
        // 先从界面拿掉立刻有反应，失败回滚
        var snapshot = JSON.stringify(s.data || { items: [] });
        var fp = String(p || "").toLowerCase();
        var next = JSON.parse(snapshot);
        next.items = (next.items || []).filter(function (x) {
          return String((x && x.path) || "").toLowerCase() !== fp;
        });
        patch({ data: next });
        httpCall("remove", { path: p }).then(load, function () {
          patch({ data: JSON.parse(snapshot), err: "移除失败，已恢复" });
        });
      }

      function addLocal(paths) {
        var next = JSON.parse(JSON.stringify(s.data || { items: [] }));
        if (!Array.isArray(next.items)) next.items = [];
        var seen = Object.create(null);
        next.items.forEach(function (x) { seen[String(x.path || "").toLowerCase()] = 1; });
        paths.forEach(function (p) {
          if (!seen[String(p).toLowerCase()]) { next.items.push({ path: p, note: "" }); seen[String(p).toLowerCase()] = 1; }
        });
        patch({ data: next });
      }

      var fileRef = React.useRef(null);

      // 用浏览器自己的文件输入挑文件，路径由 __DSH_HOST_PATHS__ 换成绝对路径
      // （宿主 spawn 的 Windows 对话框在沙箱里可能被挡住，所以这里不留它）。
      function pickAndAdd() {
        patch({ err: "" });
        var el = fileRef.current;
        if (!el) { patch({ err: "文件输入未就绪，重开面板再试" }); return; }
        el.value = "";
        el.click();
      }

      function onFilesPicked(e) {
        var fl = (e && e.target && e.target.files) || [];
        var paths = [];
        var nameless = [];
        for (var i = 0; i < fl.length; i++) {
          var p = hostPath(fl[i]);
          if (p && isAbsolutePath(p)) paths.push(p);
          else nameless.push(String((fl[i] && fl[i].name) || "?"));
        }
        if (!paths.length) {
          patch({ err: "拿不到完整路径（只拿到文件名：" + nameless.join("、") + "）。请确认是在桌面版窗口里操作；仍然不行就用右侧文件树的「＋中转站」。" });
          return;
        }
        var skipped = nameless.length
          ? "；另有 " + nameless.length + " 个拿不到完整路径已跳过：" + nameless.join("、")
          : "";
        var added = [];
        var failed = 0;
        var lastErr = "";
        var left = paths.length;
        function done() {
          left--;
          if (left > 0) return;
          if (added.length) addLocal(added);
          if (failed) patch({ err: "有 " + failed + " 个没加进去：" + lastErr + skipped });
          else patch({ err: skipped ? "已加入" + skipped : "" });
          load();
        }
        paths.forEach(function (p) {
          httpCall("add", { path: p }).then(function (r) {
            if (r && r.ok === false) { failed++; lastErr = r.error || "add 失败"; }
            else added.push(p);
            done();
          }, function (e) {
            failed++;
            lastErr = (e && e.message) || "网络错误";
            done();
          });
        });
      }

      function itemRow(it) {
        var label = it.note || baseName(it.path);
        var ext = extOf(it.path);
        var tail = dirTail(it.path);
        return h("div", {
          key: it.path, style: S.row, title: it.path,
          onMouseEnter: function (e) { e.currentTarget.style.background = C.rowHover; },
          onMouseLeave: function (e) { e.currentTarget.style.background = "transparent"; },
          onContextMenu: function (e) {
            e.preventDefault();
            e.stopPropagation();
            onReveal(it.path);
          },
        },
          h("span", {
            style: S.name,
            onClick: function () { onOpen(it.path); },
            onMouseEnter: function (e) { e.currentTarget.style.textDecoration = "underline"; },
            onMouseLeave: function (e) { e.currentTarget.style.textDecoration = "none"; },
          }, label),
          h("span", { style: S.meta, title: tail }, (ext ? ext.toUpperCase() : "") + (tail ? (ext ? " · " : "") + tail : "")),
          h("button", {
            style: S.x, title: "从站内移除（不动磁盘文件）",
            onClick: function () { onDel(it.path); },
            onMouseEnter: function (e) { e.currentTarget.style.color = "#e5534b"; },
            onMouseLeave: function (e) { e.currentTarget.style.color = "#c2c8d0"; },
          }, "✕"),
        );
      }

      var rows;
      if (s.err) {
        rows = h("div", { style: S.empty }, s.err);
      } else {
        rows = items.length
          ? items.map(function (it) { return itemRow(it); })
          : h("div", { style: S.empty }, "中转站还是空的，点下面「+ 文件」挑一个（所有会话共用）。");
      }

      var bar = h("div", { style: S.bar },
        h("button", {
          style: S.btn, onClick: pickAndAdd,
          onMouseEnter: function (e) { e.currentTarget.style.background = C.cardBgHover; e.currentTarget.style.borderColor = "#c9d8ee"; },
          onMouseLeave: function (e) { e.currentTarget.style.background = C.btnBg; e.currentTarget.style.borderColor = "#e2e5ea"; },
        }, "+ 文件"),
        h("button", {
          style: S.btn, onClick: load,
          onMouseEnter: function (e) { e.currentTarget.style.background = C.cardBgHover; e.currentTarget.style.borderColor = "#c9d8ee"; },
          onMouseLeave: function (e) { e.currentTarget.style.background = C.btnBg; e.currentTarget.style.borderColor = "#e2e5ea"; },
        }, "刷新"),
      );

      var head = h("div", { style: S.head },
        h("span", { style: S.sess }, "全部条目 " + items.length),
      );

      return h("div", { style: { width: "100%", boxSizing: "border-box" } },
        h("div", {
          style: S.card,
          onClick: function () { patch({ open: !s.open }); },
          onMouseEnter: function (e) { e.currentTarget.style.background = C.cardBgHover; },
          onMouseLeave: function (e) { e.currentTarget.style.background = C.cardBg; },
        },
          h("span", { style: { color: "#1f5fb0" } }, "▤"),
          h("span", { style: S.title }, "中转站"),
          h("span", { style: S.count }, String(items.length)),
          h("span", { style: S.caret }, s.open ? "▾" : "▸"),
        ),
        s.open ? h("div", { style: S.body },
          head, rows, bar,
          h("input", {
            type: "file",
            multiple: true,
            ref: fileRef,
            style: { display: "none" },
            onChange: onFilesPicked,
          }),
        ) : null,
      );
    }

    // 文件/目录行右侧的小按钮「＋中转站」（右侧栏的文件树、文档预览）
    function ShelfAddAction(props) {
      var p = "";
      try {
        p = String(props.absolutePath || props.path || props.filePath || "");
      } catch (e) { p = ""; }
      var done = React.useState(false);
      var ok = done[0], setOk = done[1];
      if (!p) return null;
      return h("button", {
        title: ok ? "已加入中转站" : "加入中转站",
        style: {
          border: ok ? "1px solid #cdebd8" : "1px solid transparent",
          background: ok ? "#eaf7ef" : "transparent",
          cursor: "pointer",
          fontSize: 17,
          lineHeight: 1,
          width: 24, height: 24,
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          borderRadius: 5,
          color: ok ? "#2e9e5b" : "#7f8791",
          flex: "0 0 auto",
        },
        onMouseEnter: function (e) {
          if (!ok) { e.currentTarget.style.background = "#eef3fa"; e.currentTarget.style.color = "#1f5fb0"; }
        },
        onMouseLeave: function (e) {
          if (!ok) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#7f8791"; }
        },
        onClick: function (e) {
          try { e.stopPropagation(); } catch (err) {}
          httpCall("add", { path: p })
            .then(function () {
              CACHE.at = 0;
              notifyShelf();
              setOk(true);
              setTimeout(function () { setOk(false); }, 1800);
            }, function () {});
        },
      }, ok ? "✓" : "＋");
    }

    function apply(ctx) {
      var slots = null;
      try { slots = ctx.get("slots"); } catch (e) { slots = null; }
      if (!slots || typeof slots.inject !== "function") {
        try { console.warn("[dsh-file-shelf] 没有拿到 slots 服务，卡片未挂载"); } catch (e) {}
        return;
      }
      slots.inject("sidebar.footer.action", function () {
        return slots.register({
          name: "sidebar.footer.action",
          id: "dsh-file-shelf",
          order: 3,
          inject: function () { return {}; },
        }, ShelfCard);
      });
      // 右侧栏：文件行 / 文档预览 上加「＋中转站」
      try {
        slots.inject("sidebar.right.tab.files.actions", function () {
          return slots.register({
            name: "sidebar.right.tab.files.actions",
            id: "dsh-file-shelf-add",
            order: 9,
          }, ShelfAddAction);
        });
      } catch (e) {}
      try {
        slots.inject("sidebar.right.tab.document.actions", function () {
          return slots.register({
            name: "sidebar.right.tab.document.actions",
            id: "dsh-file-shelf-add",
            order: 9,
          }, ShelfAddAction);
        });
      } catch (e) {}
    }

    return { apply: apply, inject: ["slots"] };
  },
});
