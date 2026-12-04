// Calls WebMCP tools through Playwright (page.webmcp) and makes the results easy to check.
// - Inputs are sent as plain objects; Chrome rejects inputs written as JSON text.
// - Every result comes back in the same simple shape: { isError, data, messages, ms, raw }.
// - If a call refreshes the page, this waits until the page has loaded and the tools are back,
//   so the next call doesn't fail with "tool not found".

import type { Page } from '@playwright/test';

export interface Message {
  type: 'info' | 'warning' | 'error';
  code: string;
  content: string;
}

export interface ToolResult<T = any> {
  isError: boolean;
  /** The result's data (read from the JSON text if the page didn't send it as structured data). */
  data: T;
  messages: Message[];
  ms: number;
  raw: any;
}

export interface CallOptions {
  /** True if this call will refresh the page when it succeeds. */
  expectReload?: boolean;
  /** The tools to wait for after a refresh. */
  waitFor?: string[];
  timeout?: number;
}

/** The tools the page offers right now. */
export async function listTools(page: Page) {
  return page.webmcp.tools();
}

/** Wait until all these tools are there. They appear shortly after every page load. */
export async function waitForTools(page: Page, names: string[], timeout = 20_000): Promise<number> {
  const started = Date.now();
  let last = '';
  while (Date.now() - started < timeout) {
    try {
      await page.waitForLoadState('domcontentloaded');
      const present = (await page.webmcp.tools()).map(t => t.name);
      const missing = names.filter(n => !present.includes(n));
      if (!missing.length) return Date.now() - started;
      last = `missing ${missing.join(', ')}`;
    } catch (e) {
      last = (e as Error).message; // the page was mid-refresh; try again
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`WebMCP tools not registered within ${timeout} ms (${last})`);
}

function parse(raw: any): any {
  if (raw?.structuredContent !== undefined) return raw.structuredContent;
  const text = raw?.content?.find((c: any) => c.type === 'text')?.text;
  if (text === undefined) return raw;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Call one tool. Tool errors come back as a result; this only throws if the call can't be made at all. */
export async function callTool<T = any>(
  page: Page,
  name: string,
  input: Record<string, unknown> = {},
  options: CallOptions = {},
): Promise<ToolResult<T>> {
  const { expectReload = false, waitFor = [name], timeout = 20_000 } = options;
  const reloaded = expectReload ? page.waitForEvent('load', { timeout }) : undefined;
  reloaded?.catch(() => {}); // failed calls don't refresh the page, so don't wait for one

  const started = Date.now();
  const raw = await page.webmcp.callTool(name, input);
  const ms = Date.now() - started;
  const data = parse(raw);
  const isError = raw?.isError === true;

  if (reloaded && !isError) {
    await reloaded;
    await waitForTools(page, waitFor, timeout);
  }
  return { isError, data, messages: (data && Array.isArray(data.messages) ? data.messages : []) as Message[], ms, raw };
}
