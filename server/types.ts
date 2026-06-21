// Shared type definitions for all modules

export interface PageInfo {
  pageName: string;       // 文件名（不含扩展名），如 "首页"
  htmlFile: string;       // 相对路径，如 "首页.html"
  readmeFile?: string;    // <html data-readme="..."> 声明的路径，如 "首页.md"
  title: string;          // <title> 标签内容，若缺失则取 pageName
}

export interface SelectionInfo {
  sessionId: string;
  selector: string;
  tagName: string;
  id?: string;
  className?: string;
  dataReadme?: string;
  outerHTML: string;
  isInGlobalComponent: boolean;
  globalComponentName?: string;
  timestamp?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number;
  changedFiles?: string[];
}

export interface HistoryEntry {
  versionId: string;
  timestamp: number;
  file: string;
  type: 'html' | 'markdown';
  beforeContent: string;
  afterContent: string;
  summary?: string;
}

export interface WsMessage {
  type: string;
  payload: Record<string, any>;
  sessionId?: string;
}

export interface ChatQueueItem {
  id: string;
  sessionId: string;
  userMessage: string;
  context: {
    currentPage: string;
    selectedNode?: {
      selector: string;
      outerHTML: string;
      dataReadme?: string;
    };
    isInGlobalComponent: boolean;
    globalComponentName?: string;
  };
  timestamp: number;
  processed: boolean;
}

export interface ValidateIssue {
  severity: 'error' | 'warning' | 'info';
  file: string;
  line?: number;
  message: string;
  suggestion?: string;
}

export interface GlobalComponentInfo {
  name: string;
  pages: string[];
  sampleHtml: string;
}

export interface ServerState {
  running: boolean;
  port: number;
  url: string;
  token: string;
  projectDir: string;
}
