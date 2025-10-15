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
var DRAGGING_CLASS = "is-obnotion-dragging";
var DROP_BEFORE_CLASS = "obnotion-drop-before";
var DROP_AFTER_CLASS = "obnotion-drop-after";
var ObnotionPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.draggingBlock = null;
  }
  async onload() {
    this.registerMarkdownPostProcessor((el, ctx) => {
      this.decorateBlocks(el, ctx);
    });
  }
  decorateBlocks(root, ctx) {
    const blocks = Array.from(root.children);
    const activeView = this.app.workspace.getActiveViewOfType(import_obsidian.MarkdownView);
    if (!activeView)
      return;
    for (const block of blocks) {
      if (!(block instanceof HTMLElement))
        continue;
      if (block.classList.contains(WRAPPER_CLASS))
        continue;
      if (block.matches(".frontmatter, .mod-header"))
        continue;
      if (block.closest(`.${WRAPPER_CLASS}`))
        continue;
      const info = ctx.getSectionInfo(block);
      if (!info)
        continue;
      const wrapper = this.createWrapper(block, info, ctx);
      this.registerDragEvents(wrapper.wrapper, wrapper.handle);
    }
  }
  createWrapper(block, info, ctx) {
    var _a, _b, _c, _d, _e;
    const wrapper = document.createElement("div");
    wrapper.classList.add(WRAPPER_CLASS);
    wrapper.dataset.sourcePath = ctx.sourcePath;
    wrapper.dataset.lineStart = (_b = (_a = info == null ? void 0 : info.lineStart) == null ? void 0 : _a.toString()) != null ? _b : "0";
    wrapper.dataset.lineEnd = (_d = (_c = info == null ? void 0 : info.lineEnd) == null ? void 0 : _c.toString()) != null ? _d : wrapper.dataset.lineStart;
    const handle = document.createElement("div");
    handle.classList.add(HANDLE_CLASS);
    handle.setAttribute("draggable", "true");
    handle.setAttribute("aria-label", "Drag block");
    handle.innerHTML = "<span></span>";
    const content = document.createElement("div");
    content.classList.add("obnotion-block-content");
    (_e = block.parentElement) == null ? void 0 : _e.insertBefore(wrapper, block);
    wrapper.appendChild(handle);
    wrapper.appendChild(content);
    content.appendChild(block);
    return { wrapper, handle };
  }
  registerDragEvents(wrapper, handle) {
    const onDragStart = (event) => {
      var _a, _b;
      (_a = event.dataTransfer) == null ? void 0 : _a.setData("text/plain", "obnotion");
      (_b = event.dataTransfer) == null ? void 0 : _b.setDragImage(wrapper, 24, 12);
      wrapper.classList.add(DRAGGING_CLASS);
      this.draggingBlock = wrapper;
    };
    const onDragEnd = () => {
      wrapper.classList.remove(DRAGGING_CLASS);
      this.draggingBlock = null;
      this.clearDropIndicators();
    };
    const onDragOver = (event) => {
      if (!this.draggingBlock || wrapper === this.draggingBlock)
        return;
      event.preventDefault();
      const position = this.getDropPosition(event, wrapper);
      this.showDropIndicator(wrapper, position);
    };
    const onDragLeave = () => {
      wrapper.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
    };
    const onDrop = (event) => {
      if (!this.draggingBlock || wrapper === this.draggingBlock)
        return;
      event.preventDefault();
      const position = this.getDropPosition(event, wrapper);
      this.performReorder(this.draggingBlock, wrapper, position);
      this.clearDropIndicators();
    };
    handle.addEventListener("dragstart", onDragStart);
    handle.addEventListener("dragend", onDragEnd);
    wrapper.addEventListener("dragover", onDragOver);
    wrapper.addEventListener("dragleave", onDragLeave);
    wrapper.addEventListener("drop", onDrop);
  }
  getDropPosition(event, target) {
    var _a;
    const rect = target.getBoundingClientRect();
    const offset = ((_a = event.clientY) != null ? _a : rect.top) - rect.top;
    return offset < rect.height / 2 ? "before" : "after";
  }
  showDropIndicator(wrapper, position) {
    wrapper.classList.toggle(DROP_BEFORE_CLASS, position === "before");
    wrapper.classList.toggle(DROP_AFTER_CLASS, position === "after");
  }
  clearDropIndicators() {
    const active = document.querySelectorAll(`.${DROP_BEFORE_CLASS}, .${DROP_AFTER_CLASS}`);
    active.forEach((el) => el.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS));
  }
  performReorder(source, target, position) {
    const parent = target.parentElement;
    if (!parent)
      return;
    if (position === "before") {
      parent.insertBefore(source, target);
    } else {
      parent.insertBefore(source, target.nextSibling);
    }
    this.updateMarkdown(source, target, position).catch((error) => {
      console.error("Failed to reorder block", error);
    });
  }
  async updateMarkdown(source, target, position) {
    const view = this.app.workspace.getActiveViewOfType(import_obsidian.MarkdownView);
    if (!view)
      return;
    const editor = view.editor;
    const lineStart = Number(source.dataset.lineStart);
    const lineEnd = Number(source.dataset.lineEnd);
    const targetStart = Number(target.dataset.lineStart);
    const targetEnd = Number(target.dataset.lineEnd);
    if (Number.isNaN(lineStart) || Number.isNaN(lineEnd) || Number.isNaN(targetStart) || Number.isNaN(targetEnd)) {
      return;
    }
    const blockRangeEnd = this.getLineEnd(editor, lineEnd);
    const blockText = editor.getRange({ line: lineStart, ch: 0 }, blockRangeEnd);
    const normalizedBlockText = blockText.endsWith("\n") ? blockText : blockText + "\n";
    editor.replaceRange("", { line: lineStart, ch: 0 }, blockRangeEnd);
    const blockLineCount = lineEnd - lineStart + 1;
    let insertLine = position === "before" ? targetStart : targetEnd + 1;
    if (lineStart < insertLine) {
      insertLine -= blockLineCount;
    }
    if (insertLine < 0)
      insertLine = 0;
    const insertPos = { line: insertLine, ch: 0 };
    editor.replaceRange(normalizedBlockText, insertPos);
    setTimeout(() => {
      var _a;
      (_a = view.previewMode) == null ? void 0 : _a.rerender(true);
    }, 50);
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
