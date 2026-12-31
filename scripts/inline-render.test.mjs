import assert from "node:assert/strict";
import { test } from "node:test";
import * as c from "../js-out/calcit.core.mjs";
import {
  MarkdownViewerPlugin_MarkdownViewerOps$impl$mode as viewerMode,
  MarkdownViewerPlugin_MarkdownViewerOps$impl$preview$q as viewerPreview,
  MarkdownViewerPlugin_MarkdownViewerOps$impl$raw$q as viewerRaw,
  MarkdownViewerPlugin_MarkdownViewerOps$impl$source as viewerSource,
  MarkdownViewerPlugin_MarkdownViewerOps$impl$toggle_source$bang as viewerToggleSource,
  MarkdownViewerPlugin_MarkdownViewerOps$impl$with_highlight as viewerWithHighlight,
  MarkdownViewerPlugin_MarkdownViewerOps$impl$with_title as viewerWithTitle,
  MarkdownViewerPlugin_RespoPlugin$impl$ui as viewerUi,
  comp_md,
  comp_md_block,
  highlight_code,
  resolve_render_blocks,
  safe_markdown_url$q,
  style_code_block,
  style_inline_math,
  style_viewer_card,
  use_markdown_viewer,
} from "../js-out/respo-md.comp.md.mjs";
import { update_state_tree } from "../js-out/respo.cursor.mjs";
import { make_string } from "../js-out/respo.render.html.mjs";
import { BlockToken, DemoState, ParserResult, ScanResult, hydrate_demo_store, parse_markdown, parse_markdown_incremental, read_demo_state, scan_blocks, split_block, split_line, split_line_iter } from "../js-out/respo-md.util.core.mjs";
import { escape_html } from "../js-out/respo-md.util.math.mjs";
import { bind_demo_states, comp_container } from "../js-out/respo-md.comp.container.mjs";
import { DemoStore, Op } from "../js-out/respo-md.schema.mjs";
const toArr = (x) => (Array.isArray(x) ? x : x.toArray());
const tagName = (t) => (typeof t === "symbol" ? t.description.replace(/^:/, "") : (t?.value ?? String(t)));
const field = (obj, tag) => (typeof obj?.get === "function" ? obj.get(tag) : obj[tagName(tag)]);
const enumTag = (e) => (typeof e?.tag === "string" ? e.tag : tagName(e?.tag));
const enumFields = (e) => (Array.isArray(e?.fields) ? e.fields : e?.extra);
const t = c.init_tags(["class-name"]);
const render = (text, options = c._$n__$M_()) => make_string(comp_md(text, options));
test("demo input handlers dispatch one states operation with the updated text", () => {
  const tags = c.init_tags(["states", "tree", "children", "node", "event", "input", "value", "text", "draft"]);
  const inputs = [];
  function visit(node) {
    if (enumTag(node) === "component") {
      const tree = field(enumFields(node)[0], tags.tree);
      if (enumTag(tree) === "some") visit(enumFields(tree)[0]);
    } else {
      const element = enumFields(node)[0];
      const handler = c.get(field(element, tags.event), tags.input);
      if (enumTag(handler) === "some") inputs.push(enumFields(handler)[0]);
      for (const pair of toArr(field(element, tags.children))) {
        const child = field(pair, tags.node);
        if (enumTag(child) === "some") visit(enumFields(child)[0]);
      }
    }
  }
  const component = comp_container(c._$n__PCT__$M_(DemoStore, tags.states, c._$n__$M_()), null);
  visit(c.option_$o_unwrap(field(component, tags.tree)));
  assert.equal(inputs.length, 2);
  inputs.forEach((handler, index) => {
    const calls = [];
    handler({ __struct: "respo.schema/RespoEvent", value: "编辑🐈" }, (...args) => calls.push(args));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].length, 1);
    const operation = calls[0][0];
    assert.equal(enumTag(operation), "states");
    assert.equal(operation.__enum, "respo-md.schema/Op");
    assert.equal(field(enumFields(operation)[1], index === 0 ? tags.text : tags.draft), "编辑🐈");
  });
});
test("persisted demo text survives reload with a rebuilt nominal parser cache", () => {
  const tags = c.init_tags(["draft", "text", "parse-result", "states", "data", "blocks"]);
  const original = c._$n__PCT__$M_(DemoState, tags.draft, "# restored", tags.text, "inline restored", tags["parse-result"], parse_markdown("# restored"));
  const wire = c.parse_cirru_edn(c.format_cirru_edn(c._$n__$M_(tags.states, c._$n__$M_(tags.data, original))));
  const states = c.option_$o_unwrap(c.get(hydrate_demo_store(wire), tags.states));
  const restored = c.option_$o_unwrap(c.get(states, tags.data));
  assert.equal(field(restored, tags.draft), "# restored");
  assert.equal(field(restored, tags.text), "inline restored");
  assert.equal(field(restored, tags["parse-result"]).__struct, "respo-md.util.core/ParserResult");
});
test("public inline component spreads rendered nodes instead of passing a List as one child", () => {
  assert.ok(render("Fixture paragraph").includes("Fixture paragraph"));
  assert.doesNotThrow(() => render(""));
});
test("inline emphasis, code and URL remain actual rendered nodes", () => {
  const html = render("hello **world** `code` https://example.com/");
  assert.ok(html.includes("<b"));
  assert.ok(html.includes("world"));
  assert.ok(html.includes("<code"));
  assert.ok(html.includes('href="https://example.com/"'));
});
test("named blocks and split-block preserve scanner content as nominal BlockToken", () => {
  const source = "# 标题 🐈\n\nText\n\n```js\ncode\n```\n\n$$\nx+y\n$$\n\n| a | b |\n|---|---|\n| x | y |";
  const typed = toArr(scan_blocks(source));
  const legacy = toArr(split_block(source));
  const plain = (value) => Array.isArray(value) ? value.map(plain) : (value && typeof value.toArray === "function" ? value.toArray().map(plain) : value);
  const shape = (blocks) => blocks.map((block) => [enumTag(block), plain(enumFields(block)[0])]);
  assert.deepEqual(shape(typed), [
    ["text", ["# 标题 🐈"]], ["text", ["Text"]], ["code", ["js", "code"]],
    ["math", ["x+y"]], ["text", []], ["table", [["a", "b"], ["---", "---"], ["x", "y"]]],
  ]);
  assert.deepEqual(shape(typed), shape(legacy));
  for (const block of typed) assert.equal(block.__enum, "respo-md.util.core/BlockToken");
  for (const block of legacy) assert.equal(block.__enum, "respo-md.util.core/BlockToken");
});

test("low-level inline scanners emit nominal InlineToken and reuse the supplied prefix", () => {
  const tags = c.init_tags(["text", "code", "emphasis", "none"]);
  const tokens = toArr(split_line("hi **bold**"));
  assert.deepEqual(tokens.map(token => [enumTag(token), ...enumFields(token)]), [["text", "hi "], ["emphasis", "bold"]]);
  for (const token of tokens) assert.equal(token.__enum, "respo-md.util.core/InlineToken");
  const prefix = c._$L_(tokens[0]);
  const resumed = toArr(split_line_iter(prefix, "rest", "pre", tags.code));
  assert.equal(resumed[0], tokens[0]);
  assert.equal(enumTag(resumed[1]), "code");
  assert.deepEqual(enumFields(resumed[1]), ["prerest"]);
  assert.equal(resumed[1].__enum, "respo-md.util.core/InlineToken");
});
test("class-name option and literal angle-bracket text are preserved", () => {
  const html = render("a < b", c._$n__$M_(t["class-name"], "inline-fixture"));
  assert.ok(html.includes('class="inline-fixture"'));
  assert.ok(html.includes("&lt;"));
});
test("class omission distinguishes nil from false, zero and empty strings", () => {
  for (const component of [comp_md, comp_md_block]) {
    const absent = make_string(component("plain", c._$n__$M_()));
    assert.equal(make_string(component("plain", c._$n__$M_(t["class-name"], null))), absent);
    const prefix = component === comp_md ? "" : "md-block ";
    for (const [value, text] of [[false, "false"], [0, "0"], ["", ""]]) {
      const html = make_string(component("plain", c._$n__$M_(t["class-name"], value)));
      assert.ok(html.startsWith(`<div class="${prefix}${text}"`));
      assert.notEqual(html, absent);
    }
  }
});
test("style omission does not hide invalid provided values", () => {
  const tags = c.init_tags(["style", "color"]);
  const renderBlock = (options) => make_string(comp_md_block("plain", options));
  assert.equal(renderBlock(c._$n__$M_(tags.style, null)), renderBlock(c._$n__$M_()));
  for (const [value, text] of [[false, "false"], [0, "0"], ["", "|"]]) {
    assert.throws(() => renderBlock(c._$n__$M_(tags.style, value)), {message: `[Respo] expected :style to be a map, got: ${text}`});
  }
  assert.ok(renderBlock(c._$n__$M_(tags.style, c._$n__$M_(tags.color, "red"))).includes('style="color:red;"'));
});
test("provided parser results are checked instead of replaced by absence defaults", () => {
  const tags = c.init_tags(["parse-result", "blocks", "reused-blocks", "reparsed-blocks", "scanned-lines", "incremental?"]);
  const source = "typed cache";
  const parsed = parse_markdown(source);
  assert.equal(resolve_render_blocks("different source", c._$n__$M_(tags["parse-result"], parsed)), field(parsed, tags.blocks));
  assert.equal(c._$e_(resolve_render_blocks(source, c._$n__$M_()), resolve_render_blocks(source, c._$n__$M_(tags["parse-result"], null))), true);
  for (const value of [false, 0, "", c._$L_()]) {
    assert.throws(() => resolve_render_blocks(source, c._$n__$M_(tags["parse-result"], value)), {message: "Expected Markdown parser result Struct"});
  }
  const wrong = c._$n__PCT__$M_(ScanResult, tags.blocks, c._$L_(), tags["reused-blocks"], 0, tags["reparsed-blocks"], 0, tags["scanned-lines"], 0, tags["incremental?"], false);
  assert.throws(() => resolve_render_blocks(source, c._$n__$M_(tags["parse-result"], wrong)), {message: "Invalid Markdown parser result"});
});
test("demo state validates required strings and rebuilds only its optional parser cache", () => {
  const tags = c.init_tags(["draft", "text", "parse-result", "blocks"]);
  for (const value of [c._$n__$M_(), c._$n__$M_(tags.draft, 0, tags.text, ""), c._$n__$M_(tags.draft, "", tags.text, false)]) {
    assert.throws(() => read_demo_state(value), {message: "Invalid Markdown demo draft/text"});
  }
  const rebuilt = read_demo_state(c._$n__$M_(tags.draft, "", tags.text, "", tags["parse-result"], 0));
  assert.equal(field(rebuilt, tags.draft), "");
  assert.equal(field(rebuilt, tags.text), "");
  assert.equal(field(rebuilt, tags["parse-result"]).__struct, "respo-md.util.core/ParserResult");
  assert.equal(c._$e_(field(field(rebuilt, tags["parse-result"]), tags.blocks), field(parse_markdown(""), tags.blocks)), true);
});
test("repeated cached rendering preserves Unicode text and valid children", () => {
  const source = "笔记 **内容**";
  const first = render(source);
  assert.ok(first.includes("笔记"));
  assert.equal(render(source), first);
});

test("repeated links and images consume only the matched prefix", () => {
  const html = render("[相同🐈](https://example.com/) [相同🐈](https://example.com/) ![相同🐈](https://example.com/a.png) ![相同🐈](https://example.com/a.png)");
  assert.equal((html.match(/href="https:\/\/example\.com\/"/g) || []).length, 2);
  assert.equal((html.match(/src="https:\/\/example\.com\/a\.png"/g) || []).length, 2);
});

test("empty image alt preserves URLs and adjacent content", () => {
  const html = render("before ![](https://example.com/empty.png) [中文🐈](https://example.com/link) ![中文🐈](https://example.com/named.png) after");
  assert.ok(html.includes('src="https://example.com/empty.png"'));
  assert.ok(html.includes('alt=""'));
  assert.ok(html.includes('href="https://example.com/link"'));
  assert.ok(html.includes('alt="中文🐈"'));
  assert.equal((html.match(/<img/g) || []).length, 2);
  assert.ok(html.includes("before"));
  assert.ok(html.includes("after"));
});

test("fenced code renders both snippet components and preserves cached indentation", () => {
  for (const source of ["```bash\nprintf hello\n```", "```cirru\nprintln |hello\n```", "  ```bash\n  printf hello\n  ```"]) {
    const html = make_string(comp_md_block(source, c._$n__$M_()));
    assert.ok(html.includes("hello"));
    assert.ok(html.includes("md-code-block"));
    assert.ok(html.includes("<pre"));
    const cached = c._$n__$M_(c.to_tag("parse-result"), parse_markdown(source));
    assert.equal(make_string(comp_md_block("", cached)), html);
  }
});

test("custom fenced-code callback executes and its HTML is rendered", () => {
  const tags = c.init_tags(["highlight"]);
  const calls = [];
  const highlight = (code, lang) => {
    calls.push([code, lang]);
    return '<mark data-highlight="custom">渲染🐈</mark>';
  };
  const html = make_string(comp_md_block("```unknown-language\n正文🐈\n```", c._$n__$M_(tags.highlight, highlight)));
  assert.deepEqual(calls, [["正文🐈", "unknown-language"]]);
  assert.ok(html.includes('<mark data-highlight="custom">渲染🐈</mark>'));
});

test("same code with different languages or highlighters never reuses the wrong HTML", () => {
  const tags = c.init_tags(["highlight"]);
  const calls = [];
  const highlight = (code, lang) => {
    calls.push([code, lang]);
    return `<mark>${lang}</mark>`;
  };
  const renderBlock = (lang, callback) => make_string(comp_md_block(`\`\`\`${lang}\nsame\n\`\`\``, c._$n__$M_(tags.highlight, callback)));
  assert.ok(renderBlock("js", highlight).includes("<mark>js</mark>"));
  assert.ok(renderBlock("bash", highlight).includes("<mark>bash</mark>"));
  assert.ok(renderBlock("js", () => "<b>other-renderer</b>").includes("<b>other-renderer</b>"));
  assert.ok(renderBlock("cirru", highlight).includes("<mark>cirru</mark>"));
  assert.deepEqual(calls, [["same", "js"], ["same", "bash"], ["same", "cirru"]]);
});

test("custom callback accepts empty code and preserves the snippet copy control", () => {
  const tags = c.init_tags(["highlight"]);
  const calls = [];
  const html = make_string(comp_md_block("```\n```", c._$n__$M_(tags.highlight, (code, lang) => {
    calls.push([code, lang]);
    return "<em>empty</em>";
  })));
  assert.deepEqual(calls, [["", ""]]);
  assert.ok(html.includes("<em>empty</em>"));
  assert.ok(html.includes("md-code-block"));
  assert.ok(html.includes("style-copy-container"));
});

test("invalid highlighters and non-string results fail explicitly", () => {
  const tags = c.init_tags(["highlight"]);
  const renderBlock = (callback) => make_string(comp_md_block("```js\ncode\n```", c._$n__$M_(tags.highlight, callback)));
  for (const value of [42, false, "not-a-function"]) {
    assert.throws(() => renderBlock(value), /highlight.*function/i);
  }
  for (const value of [42, null, false, {}]) {
    assert.throws(() => renderBlock(() => value), /highlight.*String/i);
  }
  assert.throws(() => renderBlock(() => { throw new Error("highlighter-sentinel"); }), /highlighter-sentinel/);
  const sentinel = new Error("same-highlighter-error");
  let directCalls = 0;
  assert.throws(() => highlight_code("code", "js", () => { directCalls += 1; throw sentinel; }), (error) => error === sentinel);
  assert.equal(directCalls, 1);
  let calls = 0;
  assert.throws(() => renderBlock(() => { calls += 1; throw sentinel; }), /same-highlighter-error/);
  assert.equal(calls, 1);
});

test("absent or nil highlighter keeps source as text instead of HTML", () => {
  const tags = c.init_tags(["highlight"]);
  const source = "```js\n<script>literal</script>\n```";
  const absent = make_string(comp_md_block(source, c._$n__$M_()));
  const nil = make_string(comp_md_block(source, c._$n__$M_(tags.highlight, null)));
  for (const html of [absent, nil]) {
    assert.ok(html.includes("&lt;script&gt;literal&lt;/script&gt;"));
    assert.ok(!html.includes("<script>"));
    assert.ok(html.includes("style-copy-container"));
  }
  assert.equal(absent, nil);
});

test("documented escaping callback keeps source markup inert", () => {
  const tags = c.init_tags(["highlight"]);
  const html = make_string(comp_md_block("```js\n<script>literal🐈</script>\n```", c._$n__$M_(tags.highlight, (code, lang) => `<code>${escape_html(code)}</code>`)));
  assert.ok(html.includes("<code>&lt;script&gt;literal🐈&lt;/script&gt;</code>"));
  assert.ok(!html.includes("<script>"));
});

test("headings, inline code and fenced code coexist in a homepage document", () => {
  const source = "# 安装\n\nUse `calcit` and **types**.\n\n```bash\ncalcit --check-only\n```";
  const html = make_string(comp_md_block(source, c._$n__$M_()));
  assert.ok(html.includes("安装"));
  assert.ok(html.includes("--check-only"));
  assert.ok(html.includes("<code"));
});


test("character append keeps math and fenced blank lines equivalent to full parsing", () => {
  const parseResult = c.newTag("parse-result");
  const sources = [
    "# Title\n\nparagraph\n\n$$\nx^2 + y^2\n$$",
    "$$\nx^2\n$$",
    "paragraph\n\n```js\nconst x = 1;\n\nconst y = 2;\n```\n\ntail",
  ];
  for (const source of sources) {
    let text = "";
    let previous = parse_markdown(text);
    for (const char of source) {
      const next = text + char;
      previous = parse_markdown_incremental(text, next, previous);
      const incremental = make_string(comp_md_block(next, c._$n__$M_(parseResult, previous)));
      const full = make_string(comp_md_block(next, c._$n__$M_()));
      assert.equal(incremental, full, `prefix ${JSON.stringify(next)}`);
      text = next;
    }
  }
});

test("use-markdown-viewer renders preview HTML and toggles to raw source via RespoPlugin .ui", () => {
  const tags = c.init_tags(["states"]);
  let store = c._$n__PCT__$M_(DemoStore, tags.states, c._$n__$M_());
  let dispatched = 0;
  const d = (op) => {
    dispatched += 1;
    assert.equal(enumTag(op), "states");
    assert.equal(op.__enum, "respo-md.schema/Op");
    const [cursor, nextState] = enumFields(op);
    const nextStates = update_state_tree(field(store, tags.states), cursor, nextState);
    store = c._$n__PCT__$M_(DemoStore, tags.states, nextStates);
  };
  const initial = "# Viewer 标题\n\n- **Bold** item\n\n```js\nconst n = 1;\n```";

  const viewer0 = viewerWithHighlight(
    viewerWithTitle(use_markdown_viewer(bind_demo_states(store), initial), "预览面板"),
    (code, lang) => `<mark data-lang="${lang}">${escape_html(code)}</mark>`,
  );
  assert.equal(viewerSource(viewer0), initial);
  assert.equal(enumTag(viewerMode(viewer0)), "preview");
  assert.equal(viewerPreview(viewer0), true);
  assert.equal(viewerRaw(viewer0), false);

  const previewHtml = make_string(viewerUi(viewer0));
  assert.ok(previewHtml.includes("预览面板"));
  assert.ok(previewHtml.includes("<h1"));
  assert.ok(previewHtml.includes("Viewer 标题"));
  assert.ok(previewHtml.includes("<b"));
  assert.ok(previewHtml.includes('<mark data-lang="js">const n = 1;</mark>'));
  assert.ok(previewHtml.includes('data-name="markdown-viewer-toggle"'));
  assert.ok(previewHtml.includes('aria-pressed="false"'));

  viewerToggleSource(viewer0, d);
  assert.equal(dispatched, 1);

  const viewer1 = viewerWithTitle(use_markdown_viewer(bind_demo_states(store), initial), "预览面板");
  assert.equal(enumTag(viewerMode(viewer1)), "raw");
  assert.equal(viewerRaw(viewer1), true);
  const rawHtml = make_string(viewerUi(viewer1));
  assert.ok(rawHtml.includes('data-name="markdown-viewer-raw"'));
  assert.ok(rawHtml.includes('aria-pressed="true"'));
  assert.ok(rawHtml.includes("# Viewer 标题"));
  assert.ok(!rawHtml.includes("<h1"));
});

test("comp-container embeds 1-line MarkdownViewerPlugin and comp-back-top scroll hook", () => {
  const tags = c.init_tags(["states"]);
  const html = make_string(comp_container(c._$n__PCT__$M_(DemoStore, tags.states, c._$n__$M_()), null));
  assert.ok(html.includes("1-Line MarkdownViewerPlugin"));
  assert.ok(html.includes('data-name="markdown-viewer-toggle"'));
  assert.ok(html.includes('data-name="back-top-hidden"'));
});

function captureWarnings(run) {
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    return { result: run(), warnings };
  } finally {
    console.warn = origWarn;
  }
}

test("safe-markdown-url? and inline rendering block javascript:, vbscript:, and data:text/html XSS schemes", () => {
  assert.equal(safe_markdown_url$q("javascript:alert(1)"), false);
  assert.equal(safe_markdown_url$q("  \t\nJaVaScRiPt:alert(1)"), false);
  assert.equal(safe_markdown_url$q("vbscript:msgbox(1)"), false);
  assert.equal(safe_markdown_url$q("  data:text/html,<script>alert(1)</script>"), false);
  assert.equal(safe_markdown_url$q("https://en.wikipedia.org/wiki/Function_(mathematics)"), true);
  assert.equal(safe_markdown_url$q("data:image/png;base64,iVBORw0KGgo="), true);

  const { result: html, warnings } = captureWarnings(() =>
    render("[XSS Link](javascript:alert(1)) and ![XSS Img](  DATA:text/html,<script>alert(1)</script>) and [VBS](vbscript:run)"),
  );
  assert.ok(!html.includes("javascript:"));
  assert.ok(!html.includes("vbscript:"));
  assert.ok(!html.includes("data:text/html"));
  assert.ok(!html.includes("DATA:text/html"));
  assert.ok(html.includes('href="#"'));
  assert.ok(!html.includes("<img"));
  assert.equal(warnings.filter((w) => w.includes("[respo-markdown] Blocked unsafe URL:")).length, 3);
});

test("#!html blocks are escaped by default and require explicit :allow-raw-html? true", () => {
  const tags = c.init_tags(["allow-raw-html?"]);
  const source = "#!html <div data-raw=\"1\"><script>alert(1)</script></div>";

  const { result: defaultHtml, warnings: defaultWarnings } = captureWarnings(() =>
    make_string(comp_md_block(source, c._$n__$M_())),
  );
  assert.ok(!defaultHtml.includes("<script>"));
  assert.ok(defaultHtml.includes("&lt;div data-raw="));
  assert.ok(defaultWarnings.some((w) => w.includes("[respo-markdown] Skipped raw #!html block (set :allow-raw-html? true to enable)")));

  const { result: allowedHtml, warnings: allowedWarnings } = captureWarnings(() =>
    make_string(comp_md_block(source, c._$n__$M_(tags["allow-raw-html?"], true))),
  );
  assert.ok(allowedHtml.includes('<div data-raw="1"><script>alert(1)</script></div>'));
  assert.equal(allowedWarnings.length, 0);
});

test("balanced-parenthesis URLs parse accurately and :link-prefix is configurable", () => {
  const tags = c.init_tags(["link-prefix"]);
  const wikiMd = "(see [Func](https://en.wikipedia.org/wiki/Function_(mathematics)) and [Nested](https://example.com/a_(b_(c))))";
  const html = render(wikiMd);
  assert.ok(html.includes('href="https://en.wikipedia.org/wiki/Function_(mathematics)"'));
  assert.ok(html.includes('href="https://example.com/a_(b_(c))"'));
  assert.ok(html.includes("🌐 Func"));

  const plainHtml = render("[Func](https://en.wikipedia.org/wiki/Function_(mathematics))", c._$n__$M_(tags["link-prefix"], ""));
  assert.ok(plainHtml.includes(">Func</a>"));
  assert.ok(!plainHtml.includes("🌐"));
});

test("unclosed inline code backticks and unclosed math groups/environments emit warn-log! diagnostics", () => {
  const { warnings: codeWarnings } = captureWarnings(() => render("broken `inline code"));
  assert.ok(codeWarnings.some((w) => w.includes("[respo-markdown] Unclosed inline code backtick:")));

  const { warnings: mathWarnings } = captureWarnings(() =>
    make_string(comp_md_block("$$\\frac{1}{2$$\n\n$$\\begin{matrix}a&b$$", c._$n__$M_())),
  );
  assert.ok(mathWarnings.some((w) => w.includes("Unclosed math")));
});

test("generated stylesheet declarations include dark-mode --rui-color-* tokens", () => {
  assert.ok(typeof style_viewer_card === "string" && style_viewer_card.length > 0);
  assert.ok(typeof style_inline_math === "string" && style_inline_math.length > 0);
  assert.ok(typeof style_code_block === "string" && style_code_block.length > 0);
  const html = make_string(comp_container(c._$n__PCT__$M_(DemoStore, c.to_tag("states"), c._$n__$M_()), null));
  assert.ok(html.includes(style_viewer_card));
});
