import {
  Editor,
  MarkdownPostProcessorContext,
  MarkdownRenderChild,
  MarkdownSectionInformation,
  MarkdownView,
  Plugin,
} from 'obsidian';

type DropPosition = 'before' | 'after';

const WRAPPER_CLASS = 'obnotion-block-wrapper';
const HANDLE_CLASS = 'obnotion-block-handle';
const CONTENT_CLASS = 'obnotion-block-content';
const DRAGGING_CLASS = 'is-obnotion-dragging';
const DROP_BEFORE_CLASS = 'obnotion-drop-before';
const DROP_AFTER_CLASS = 'obnotion-drop-after';

class DraggableBlock extends MarkdownRenderChild {
  public wrapperEl!: HTMLElement;
  public handleEl!: HTMLElement;
  public contentEl!: HTMLElement;

  private cleanup: Array<() => void> = [];

  constructor(
    containerEl: HTMLElement,
    public sectionInfo: MarkdownSectionInformation,
    private ctx: MarkdownPostProcessorContext,
    private plugin: ObnotionPlugin,
  ) {
    super(containerEl);
  }

  get lineCount(): number {
    return Math.max(1, this.sectionInfo.lineEnd - this.sectionInfo.lineStart + 1);
  }

  onload(): void {
    const { wrapper, handle, content } = this.plugin.createWrapper(this.containerEl);
    this.wrapperEl = wrapper;
    this.handleEl = handle;
    this.contentEl = content;

    this.applyMetadata();
    this.plugin.registerBlock(this);
    this.bindEvents();
  }

  onunload(): void {
    this.cleanupListeners();
    this.plugin.unregisterBlock(this);
    this.wrapperEl?.classList.remove(DRAGGING_CLASS, DROP_BEFORE_CLASS, DROP_AFTER_CLASS);

    if (this.wrapperEl && this.contentEl && this.wrapperEl.parentElement) {
      if (this.contentEl.contains(this.containerEl)) {
        this.wrapperEl.parentElement.insertBefore(this.containerEl, this.wrapperEl);
      }
      this.wrapperEl.remove();
    }
  }

  updateLines(start: number, end: number, editor: Editor): void {
    this.sectionInfo = {
      ...this.sectionInfo,
      lineStart: start,
      lineEnd: end,
      text: this.plugin.extractEditorText(editor, start, end),
    };
    this.applyMetadata();
  }

  shiftLines(delta: number, editor: Editor): void {
    this.updateLines(this.sectionInfo.lineStart + delta, this.sectionInfo.lineEnd + delta, editor);
  }

  private bindEvents(): void {
    const onDragStart = (event: DragEvent) => {
      if (!this.plugin.startDrag(this, event)) {
        event.preventDefault();
        return;
      }
    };

    const onDragEnd = () => {
      this.plugin.finishDrag(this);
    };

    const onDragOver = (event: DragEvent) => {
      this.plugin.handleDragOver(this, event);
    };

    const onDragLeave = () => {
      this.plugin.handleDragLeave(this);
    };

    const onDrop = (event: DragEvent) => {
      this.plugin.handleDrop(this, event);
    };

    this.handleEl.setAttribute('draggable', 'true');
    this.handleEl.setAttribute('aria-label', 'Drag block');
    this.handleEl.setAttribute('role', 'button');
    this.handleEl.setAttribute('tabindex', '0');

    this.handleEl.addEventListener('dragstart', onDragStart);
    this.handleEl.addEventListener('dragend', onDragEnd);
    this.wrapperEl.addEventListener('dragover', onDragOver);
    this.wrapperEl.addEventListener('dragleave', onDragLeave);
    this.wrapperEl.addEventListener('drop', onDrop);

    this.cleanup.push(() => this.handleEl.removeEventListener('dragstart', onDragStart));
    this.cleanup.push(() => this.handleEl.removeEventListener('dragend', onDragEnd));
    this.cleanup.push(() => this.wrapperEl.removeEventListener('dragover', onDragOver));
    this.cleanup.push(() => this.wrapperEl.removeEventListener('dragleave', onDragLeave));
    this.cleanup.push(() => this.wrapperEl.removeEventListener('drop', onDrop));
  }

  private applyMetadata(): void {
    if (!this.wrapperEl) return;
    this.wrapperEl.dataset.sourcePath = this.ctx.sourcePath;
    this.wrapperEl.dataset.lineStart = String(this.sectionInfo.lineStart);
    this.wrapperEl.dataset.lineEnd = String(this.sectionInfo.lineEnd);
  }

  private cleanupListeners(): void {
    this.cleanup.forEach((dispose) => dispose());
    this.cleanup.length = 0;
  }
}

export default class ObnotionPlugin extends Plugin {
  private activeBlock: DraggableBlock | null = null;
  private dragGhost: HTMLElement | null = null;
  private dragLocked = false;
  private blocks = new Set<DraggableBlock>();

  async onload(): Promise<void> {
    this.registerMarkdownPostProcessor((element, ctx) => {
      this.decorate(element, ctx);
    });
  }

  onunload(): void {
    this.dragGhost?.remove();
    this.dragGhost = null;
    this.blocks.clear();
    this.activeBlock = null;
  }

  createWrapper(block: HTMLElement): { wrapper: HTMLElement; handle: HTMLElement; content: HTMLElement } {
    const wrapper = document.createElement('div');
    wrapper.classList.add(WRAPPER_CLASS);

    const handle = document.createElement('div');
    handle.classList.add(HANDLE_CLASS);
    handle.innerHTML = '<span></span>';

    const content = document.createElement('div');
    content.classList.add(CONTENT_CLASS);

    block.parentElement?.insertBefore(wrapper, block);
    wrapper.appendChild(handle);
    wrapper.appendChild(content);
    content.appendChild(block);

    return { wrapper, handle, content };
  }

  registerBlock(block: DraggableBlock): void {
    this.blocks.add(block);
  }

  unregisterBlock(block: DraggableBlock): void {
    if (this.activeBlock === block) {
      this.finishDrag(block);
    }
    this.blocks.delete(block);
  }

  startDrag(block: DraggableBlock, event: DragEvent): boolean {
    if (this.dragLocked || this.activeBlock === block) {
      return false;
    }

    this.activeBlock = block;
    block.wrapperEl.classList.add(DRAGGING_CLASS);

    const dataTransfer = event.dataTransfer;
    if (dataTransfer) {
      dataTransfer.effectAllowed = 'move';
      dataTransfer.setData('text/plain', 'obnotion-block');

      this.dragGhost?.remove();
      this.dragGhost = this.createDragGhost(block.wrapperEl);
      if (this.dragGhost) {
        document.body.appendChild(this.dragGhost);
        const rect = block.wrapperEl.getBoundingClientRect();
        dataTransfer.setDragImage(this.dragGhost, rect.width / 2, rect.height / 2);
      }
    }

    return true;
  }

  finishDrag(block: DraggableBlock): void {
    if (this.activeBlock === block) {
      this.activeBlock.wrapperEl.classList.remove(DRAGGING_CLASS);
    }
    this.activeBlock = null;
    this.clearDropIndicators();
    this.dragGhost?.remove();
    this.dragGhost = null;
  }

  handleDragOver(target: DraggableBlock, event: DragEvent): void {
    if (!this.activeBlock || this.activeBlock === target) return;
    event.preventDefault();
    this.clearDropIndicators();
    const position = this.getDropPosition(event, target.wrapperEl);
    this.applyDropIndicator(target.wrapperEl, position);
  }

  handleDragLeave(target: DraggableBlock): void {
    target.wrapperEl.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
  }

  handleDrop(target: DraggableBlock, event: DragEvent): void {
    if (!this.activeBlock || this.activeBlock === target) return;
    event.preventDefault();
    const position = this.getDropPosition(event, target.wrapperEl);
    this.reorderBlocks(this.activeBlock, target, position);
    this.finishDrag(this.activeBlock);
  }

  private decorate(root: HTMLElement, ctx: MarkdownPostProcessorContext): void {
    const children = Array.from(root.children) as HTMLElement[];
    if (!children.length) return;

    for (const child of children) {
      if (!this.shouldEnhance(child)) continue;
      const info = ctx.getSectionInfo(child);
      if (!info) continue;

      const block = new DraggableBlock(child, info, ctx, this);
      ctx.addChild(block);
    }
  }

  private shouldEnhance(element: HTMLElement): boolean {
    if (!(element instanceof HTMLElement)) return false;
    if (element.classList.contains(WRAPPER_CLASS)) return false;
    if (element.closest(`.${WRAPPER_CLASS}`)) return false;
    if (element.matches('style, script, link')) return false;
    if (element.classList.contains('frontmatter')) return false;
    if (element.classList.contains('mod-header')) return false;
    return true;
  }

  private reorderBlocks(source: DraggableBlock, target: DraggableBlock, position: DropPosition): void {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return;

    const editor = view.editor;
    const parent = target.wrapperEl.parentElement;
    if (!parent) return;

    const sourceStart = source.sectionInfo.lineStart;
    const sourceEnd = source.sectionInfo.lineEnd;
    const targetStart = target.sectionInfo.lineStart;
    const targetEnd = target.sectionInfo.lineEnd;

    const blockRangeEnd = this.getLineEnd(editor, sourceEnd);
    const blockText = editor.getRange({ line: sourceStart, ch: 0 }, blockRangeEnd);
    const normalizedText = blockText.endsWith('\n') ? blockText : `${blockText}\n`;

    editor.replaceRange('', { line: sourceStart, ch: 0 }, blockRangeEnd);

    const blockLineCount = source.lineCount;
    let insertLine = position === 'before' ? targetStart : targetEnd + 1;
    if (sourceStart < insertLine) {
      insertLine -= blockLineCount;
    }
    if (insertLine < 0) insertLine = 0;

    editor.replaceRange(normalizedText, { line: insertLine, ch: 0 });

    if (position === 'before') {
      parent.insertBefore(source.wrapperEl, target.wrapperEl);
    } else {
      parent.insertBefore(source.wrapperEl, target.wrapperEl.nextSibling);
    }

    const movedDown = insertLine > sourceStart;

    for (const block of this.blocks) {
      if (block === source) continue;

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

  private lockDragUntilSync(view: MarkdownView): void {
    this.dragLocked = true;
    window.setTimeout(() => {
      view.previewMode?.rerender(true);
      this.dragLocked = false;
    }, 120);
  }

  private getDropPosition(event: DragEvent, target: HTMLElement): DropPosition {
    const rect = target.getBoundingClientRect();
    const offsetY = (event.clientY ?? rect.top) - rect.top;
    return offsetY < rect.height / 2 ? 'before' : 'after';
  }

  private applyDropIndicator(wrapper: HTMLElement, position: DropPosition): void {
    wrapper.classList.toggle(DROP_BEFORE_CLASS, position === 'before');
    wrapper.classList.toggle(DROP_AFTER_CLASS, position === 'after');
  }

  private clearDropIndicators(): void {
    for (const block of this.blocks) {
      block.wrapperEl.classList.remove(DROP_BEFORE_CLASS, DROP_AFTER_CLASS);
    }
  }

  private createDragGhost(source: HTMLElement): HTMLElement {
    const ghost = source.cloneNode(true) as HTMLElement;
    ghost.style.position = 'absolute';
    ghost.style.top = '-1000px';
    ghost.style.left = '-1000px';
    ghost.style.width = `${source.clientWidth}px`;
    ghost.style.pointerEvents = 'none';
    ghost.style.opacity = '0.75';
    return ghost;
  }

  extractEditorText(editor: Editor, start: number, end: number): string {
    if (start > end) return '';
    const rangeEnd = this.getLineEnd(editor, end);
    return editor.getRange({ line: start, ch: 0 }, rangeEnd);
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
