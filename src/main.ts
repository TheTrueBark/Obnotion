import { Editor, MarkdownPostProcessorContext, MarkdownView, Plugin, SectionInfo } from 'obsidian';

type DropPosition = 'before' | 'after';

const WRAPPER_CLASS = 'obnotion-block-wrapper';
const HANDLE_CLASS = 'obnotion-block-handle';
const DRAGGING_CLASS = 'is-obnotion-dragging';
const DROP_BEFORE_CLASS = 'obnotion-drop-before';
const DROP_AFTER_CLASS = 'obnotion-drop-after';

export default class ObnotionPlugin extends Plugin {
  private draggingBlock: HTMLElement | null = null;

  async onload(): Promise<void> {
    this.registerMarkdownPostProcessor((el, ctx) => {
      this.decorateBlocks(el, ctx);
    });
  }

  private decorateBlocks(root: HTMLElement, ctx: MarkdownPostProcessorContext) {
    const blocks = Array.from(root.children) as HTMLElement[];
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) return;

    for (const block of blocks) {
      if (!(block instanceof HTMLElement)) continue;
      if (block.classList.contains(WRAPPER_CLASS)) continue;
      if (block.matches('.frontmatter, .mod-header')) continue;
      if (block.closest(`.${WRAPPER_CLASS}`)) continue;

      const info = ctx.getSectionInfo(block);
      if (!info) continue;

      const wrapper = this.createWrapper(block, info, ctx);
      this.registerDragEvents(wrapper.wrapper, wrapper.handle);
    }
  }

  private createWrapper(block: HTMLElement, info: SectionInfo, ctx: MarkdownPostProcessorContext) {
    const wrapper = document.createElement('div');
    wrapper.classList.add(WRAPPER_CLASS);
    wrapper.dataset.sourcePath = ctx.sourcePath;
    wrapper.dataset.lineStart = info?.lineStart?.toString() ?? '0';
    wrapper.dataset.lineEnd = info?.lineEnd?.toString() ?? wrapper.dataset.lineStart;

    const handle = document.createElement('div');
    handle.classList.add(HANDLE_CLASS);
    handle.setAttribute('draggable', 'true');
    handle.setAttribute('aria-label', 'Drag block');
    handle.innerHTML = '<span></span>';

    const content = document.createElement('div');
    content.classList.add('obnotion-block-content');

    block.parentElement?.insertBefore(wrapper, block);
    wrapper.appendChild(handle);
    wrapper.appendChild(content);
    content.appendChild(block);

    return { wrapper, handle };
  }

  private registerDragEvents(wrapper: HTMLElement, handle: HTMLElement) {
    const onDragStart = (event: DragEvent) => {
      event.dataTransfer?.setData('text/plain', 'obnotion');
      event.dataTransfer?.setDragImage(wrapper, 24, 12);
      wrapper.classList.add(DRAGGING_CLASS);
      this.draggingBlock = wrapper;
    };

    const onDragEnd = () => {
      wrapper.classList.remove(DRAGGING_CLASS);
      this.draggingBlock = null;
      this.clearDropIndicators();
    };

    const onDragOver = (event: DragEvent) => {
      if (!this.draggingBlock || wrapper === this.draggingBlock) return;
      event.preventDefault();
      const position = this.getDropPosition(event, wrapper);
      this.showDropIndicator(wrapper, position);
    };

    const onDragLeave = () => {
      wrapper.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
    };

    const onDrop = (event: DragEvent) => {
      if (!this.draggingBlock || wrapper === this.draggingBlock) return;
      event.preventDefault();
      const position = this.getDropPosition(event, wrapper);
      this.performReorder(this.draggingBlock, wrapper, position);
      this.clearDropIndicators();
    };

    handle.addEventListener('dragstart', onDragStart);
    handle.addEventListener('dragend', onDragEnd);
    wrapper.addEventListener('dragover', onDragOver);
    wrapper.addEventListener('dragleave', onDragLeave);
    wrapper.addEventListener('drop', onDrop);
  }

  private getDropPosition(event: DragEvent, target: HTMLElement): DropPosition {
    const rect = target.getBoundingClientRect();
    const offset = (event.clientY ?? rect.top) - rect.top;
    return offset < rect.height / 2 ? 'before' : 'after';
  }

  private showDropIndicator(wrapper: HTMLElement, position: DropPosition) {
    wrapper.classList.toggle(DROP_BEFORE_CLASS, position === 'before');
    wrapper.classList.toggle(DROP_AFTER_CLASS, position === 'after');
  }

  private clearDropIndicators() {
    const active = document.querySelectorAll(`.${DROP_BEFORE_CLASS}, .${DROP_AFTER_CLASS}`);
    active.forEach((el) => el.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS));
  }

  private performReorder(source: HTMLElement, target: HTMLElement, position: DropPosition) {
    const parent = target.parentElement;
    if (!parent) return;
    if (position === 'before') {
      parent.insertBefore(source, target);
    } else {
      parent.insertBefore(source, target.nextSibling);
    }
    this.updateMarkdown(source, target, position).catch((error) => {
      console.error('Failed to reorder block', error);
    });
  }

  private async updateMarkdown(source: HTMLElement, target: HTMLElement, position: DropPosition) {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return;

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
    const normalizedBlockText = blockText.endsWith('\n') ? blockText : blockText + '\n';

    editor.replaceRange('', { line: lineStart, ch: 0 }, blockRangeEnd);

    const blockLineCount = lineEnd - lineStart + 1;
    let insertLine = position === 'before' ? targetStart : targetEnd + 1;
    if (lineStart < insertLine) {
      insertLine -= blockLineCount;
    }
    if (insertLine < 0) insertLine = 0;

    const insertPos = { line: insertLine, ch: 0 };
    editor.replaceRange(normalizedBlockText, insertPos);

    setTimeout(() => {
      view.previewMode?.rerender(true);
    }, 50);
  }

  private getLineEnd(editor: Editor, line: number) {
    const lastLineIndex = editor.lineCount() - 1;
    if (line >= lastLineIndex) {
      const text = editor.getLine(lastLineIndex) ?? '';
      return { line: lastLineIndex, ch: text.length };
    }
    return { line: line + 1, ch: 0 };
  }
}
