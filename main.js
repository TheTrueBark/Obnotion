"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ObnotionPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");
var WRAPPER_CLASS = "obnotion-block-wrapper";
var HANDLE_CLASS = "obnotion-block-handle";
var CONTENT_CLASS = "obnotion-block-content";
var DRAGGING_CLASS = "is-obnotion-dragging";
var DROP_BEFORE_CLASS = "obnotion-drop-before";
var DROP_AFTER_CLASS = "obnotion-drop-after";
var DraggableBlock = class extends import_obsidian.MarkdownRenderChild {
  constructor(containerEl, sectionInfo, ctx, plugin) {
    super(containerEl);
    this.sectionInfo = sectionInfo;
    this.ctx = ctx;
    this.plugin = plugin;
    this.cleanup = [];
  }
  get lineCount() {
    return Math.max(1, this.sectionInfo.lineEnd - this.sectionInfo.lineStart + 1);
  }
  onload() {
    const { wrapper, handle, content } = this.plugin.createWrapper(this.containerEl);
    this.wrapperEl = wrapper;
    this.handleEl = handle;
    this.contentEl = content;
    this.applyMetadata();
    this.plugin.registerBlock(this);
    this.bindEvents();
  }
  onunload() {
    var _a;
    this.cleanupListeners();
    this.plugin.unregisterBlock(this);
    (_a = this.wrapperEl) == null ? void 0 : _a.classList.remove(DRAGGING_CLASS, DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
    if (this.wrapperEl && this.contentEl && this.wrapperEl.parentElement) {
      if (this.contentEl.contains(this.containerEl)) {
        this.wrapperEl.parentElement.insertBefore(this.containerEl, this.wrapperEl);
      }
      this.wrapperEl.remove();
    }
  }
  updateLines(start, end, editor) {
    this.sectionInfo = {
      ...this.sectionInfo,
      lineStart: start,
      lineEnd: end,
      text: this.plugin.extractEditorText(editor, start, end)
    };
    this.applyMetadata();
  }
  shiftLines(delta, editor) {
    this.updateLines(this.sectionInfo.lineStart + delta, this.sectionInfo.lineEnd + delta, editor);
  }
  bindEvents() {
    const onDragStart = (event) => {
      if (!this.plugin.startDrag(this, event)) {
        event.preventDefault();
        return;
      }
    };
    const onDragEnd = () => {
      this.plugin.finishDrag(this);
    };
    const onDragOver = (event) => {
      this.plugin.handleDragOver(this, event);
    };
    const onDragLeave = () => {
      this.plugin.handleDragLeave(this);
    };
    const onDrop = (event) => {
      this.plugin.handleDrop(this, event);
    };
    this.handleEl.setAttribute("draggable", "true");
    this.handleEl.setAttribute("aria-label", "Drag block");
    this.handleEl.setAttribute("role", "button");
    this.handleEl.setAttribute("tabindex", "0");
    this.handleEl.addEventListener("dragstart", onDragStart);
    this.handleEl.addEventListener("dragend", onDragEnd);
    this.wrapperEl.addEventListener("dragover", onDragOver);
    this.wrapperEl.addEventListener("dragleave", onDragLeave);
    this.wrapperEl.addEventListener("drop", onDrop);
    this.cleanup.push(() => this.handleEl.removeEventListener("dragstart", onDragStart));
    this.cleanup.push(() => this.handleEl.removeEventListener("dragend", onDragEnd));
    this.cleanup.push(() => this.wrapperEl.removeEventListener("dragover", onDragOver));
    this.cleanup.push(() => this.wrapperEl.removeEventListener("dragleave", onDragLeave));
    this.cleanup.push(() => this.wrapperEl.removeEventListener("drop", onDrop));
  }
  applyMetadata() {
    if (!this.wrapperEl)
      return;
    this.wrapperEl.dataset.sourcePath = this.ctx.sourcePath;
    this.wrapperEl.dataset.lineStart = String(this.sectionInfo.lineStart);
    this.wrapperEl.dataset.lineEnd = String(this.sectionInfo.lineEnd);
  }
  cleanupListeners() {
    this.cleanup.forEach((dispose) => dispose());
    this.cleanup.length = 0;
  }
};
var ObnotionPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.activeBlock = null;
    this.dragGhost = null;
    this.dragLocked = false;
    this.blocks = /* @__PURE__ */ new Set();
  }
  async onload() {
    this.registerMarkdownPostProcessor((element, ctx) => {
      this.decorate(element, ctx);
    });
  }
  onunload() {
    var _a;
    (_a = this.dragGhost) == null ? void 0 : _a.remove();
    this.dragGhost = null;
    this.blocks.clear();
    this.activeBlock = null;
  }
  createWrapper(block) {
    var _a;
    const wrapper = document.createElement("div");
    wrapper.classList.add(WRAPPER_CLASS);
    const handle = document.createElement("div");
    handle.classList.add(HANDLE_CLASS);
    handle.innerHTML = "<span></span>";
    const content = document.createElement("div");
    content.classList.add(CONTENT_CLASS);
    (_a = block.parentElement) == null ? void 0 : _a.insertBefore(wrapper, block);
    wrapper.appendChild(handle);
    wrapper.appendChild(content);
    content.appendChild(block);
    return { wrapper, handle, content };
  }
  registerBlock(block) {
    this.blocks.add(block);
  }
  unregisterBlock(block) {
    if (this.activeBlock === block) {
      this.finishDrag(block);
    }
    this.blocks.delete(block);
  }
  startDrag(block, event) {
    var _a;
    if (this.dragLocked || this.activeBlock === block) {
      return false;
    }
    this.activeBlock = block;
    block.wrapperEl.classList.add(DRAGGING_CLASS);
    const dataTransfer = event.dataTransfer;
    if (dataTransfer) {
      dataTransfer.effectAllowed = "move";
      dataTransfer.setData("text/plain", "obnotion-block");
      (_a = this.dragGhost) == null ? void 0 : _a.remove();
      this.dragGhost = this.createDragGhost(block.wrapperEl);
      if (this.dragGhost) {
        document.body.appendChild(this.dragGhost);
        const rect = block.wrapperEl.getBoundingClientRect();
        dataTransfer.setDragImage(this.dragGhost, rect.width / 2, rect.height / 2);
      }
    }
    return true;
  }
  finishDrag(block) {
    var _a;
    if (this.activeBlock === block) {
      this.activeBlock.wrapperEl.classList.remove(DRAGGING_CLASS);
    }
    this.activeBlock = null;
    this.clearDropIndicators();
    (_a = this.dragGhost) == null ? void 0 : _a.remove();
    this.dragGhost = null;
  }
  handleDragOver(target, event) {
    if (!this.activeBlock || this.activeBlock === target)
      return;
    event.preventDefault();
    this.clearDropIndicators();
    const position = this.getDropPosition(event, target.wrapperEl);
    this.applyDropIndicator(target.wrapperEl, position);
  }
  handleDragLeave(target) {
    target.wrapperEl.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
  }
  handleDrop(target, event) {
    if (!this.activeBlock || this.activeBlock === target)
      return;
    event.preventDefault();
    const position = this.getDropPosition(event, target.wrapperEl);
    this.reorderBlocks(this.activeBlock, target, position);
    this.finishDrag(this.activeBlock);
  }
  decorate(root, ctx) {
    const children = Array.from(root.children);
    if (!children.length)
      return;
    for (const child of children) {
      if (!this.shouldEnhance(child))
        continue;
      const info = ctx.getSectionInfo(child);
      if (!info)
        continue;
      const block = new DraggableBlock(child, info, ctx, this);
      ctx.addChild(block);
    }
  }
  shouldEnhance(element) {
    if (!(element instanceof HTMLElement))
      return false;
    if (element.classList.contains(WRAPPER_CLASS))
      return false;
    if (element.closest(`.${WRAPPER_CLASS}`))
      return false;
    if (element.matches("style, script, link"))
      return false;
    if (element.classList.contains("frontmatter"))
      return false;
    if (element.classList.contains("mod-header"))
      return false;
    return true;
  }
  reorderBlocks(source, target, position) {
    const view = this.app.workspace.getActiveViewOfType(import_obsidian.MarkdownView);
    if (!view)
      return;
    const editor = view.editor;
    const parent = target.wrapperEl.parentElement;
    if (!parent)
      return;
    const sourceStart = source.sectionInfo.lineStart;
    const sourceEnd = source.sectionInfo.lineEnd;
    const targetStart = target.sectionInfo.lineStart;
    const targetEnd = target.sectionInfo.lineEnd;
    const blockRangeEnd = this.getLineEnd(editor, sourceEnd);
    const blockText = editor.getRange({ line: sourceStart, ch: 0 }, blockRangeEnd);
    const normalizedText = blockText.endsWith("\n") ? blockText : `${blockText}
`;
    editor.replaceRange("", { line: sourceStart, ch: 0 }, blockRangeEnd);
    const blockLineCount = source.lineCount;
    let insertLine = position === "before" ? targetStart : targetEnd + 1;
    if (sourceStart < insertLine) {
      insertLine -= blockLineCount;
    }
    if (insertLine < 0)
      insertLine = 0;
    editor.replaceRange(normalizedText, { line: insertLine, ch: 0 });
    if (position === "before") {
      parent.insertBefore(source.wrapperEl, target.wrapperEl);
    } else {
      parent.insertBefore(source.wrapperEl, target.wrapperEl.nextSibling);
    }
    const movedDown = insertLine > sourceStart;
    for (const block of this.blocks) {
      if (block === source)
        continue;
      const start = block.sectionInfo.lineStart;
      if (movedDown) {
        if (start > sourceEnd && start <= insertLine) {
          block.shiftLines(-blockLineCount, editor);
        }
      } else {
        if (start >= insertLine && start < sourceStart) {
          block.shiftLines(blockLineCount, editor);
        }
      }
    }
    const newEnd = insertLine + blockLineCount - 1;
    source.updateLines(insertLine, newEnd, editor);
    this.lockDragUntilSync(view);
  }
  lockDragUntilSync(view) {
    this.dragLocked = true;
    window.setTimeout(() => {
      var _a;
      (_a = view.previewMode) == null ? void 0 : _a.rerender(true);
      this.dragLocked = false;
    }, 120);
  }
  getDropPosition(event, target) {
    var _a;
    const rect = target.getBoundingClientRect();
    const offsetY = ((_a = event.clientY) != null ? _a : rect.top) - rect.top;
    return offsetY < rect.height / 2 ? "before" : "after";
  }
  applyDropIndicator(wrapper, position) {
    wrapper.classList.toggle(DROP_BEFORE_CLASS, position === "before");
    wrapper.classList.toggle(DROP_AFTER_CLASS, position === "after");
  }
  clearDropIndicators() {
    for (const block of this.blocks) {
      block.wrapperEl.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
    }
  }
  createDragGhost(source) {
    const ghost = source.cloneNode(true);
    ghost.style.position = "absolute";
    ghost.style.top = "-1000px";
    ghost.style.left = "-1000px";
    ghost.style.width = `${source.clientWidth}px`;
    ghost.style.pointerEvents = "none";
    ghost.style.opacity = "0.75";
    return ghost;
  }
  extractEditorText(editor, start, end) {
    if (start > end)
      return "";
    const rangeEnd = this.getLineEnd(editor, end);
    return editor.getRange({ line: start, ch: 0 }, rangeEnd);
  }
  getLineEnd(editor, line) {
    var _a;
    const lastLineIndex = editor.lineCount() - 1;
    if (line >= lastLineIndex) {
      const text = (_a = editor.getLine(lastLineIndex)) != null ? _a : "";
      return { line: lastLineIndex, ch: text.length };
    }
    return { line: line + 1, ch: 0 };
  }
};
