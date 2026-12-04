// The shop's WebMCP tools, as an AI agent sees them. The page objects in src/pages/ cover what a
// person sees; this covers what an agent calls. Tests call tools only through here, because this is
// where the waiting after a page refresh is handled.

import type { Page } from '@playwright/test';
import { toolDef, toolNames, type Contract } from '../contract/load';
import { callTool, listTools, type ToolResult } from '../webmcp/client';

export class ShopTools {
  constructor(readonly page: Page, readonly contract: Contract, readonly reloadMode: boolean) {}

  /** The tools the page offers right now. */
  tools() {
    return listTools(this.page);
  }

  /** Call a tool. If the call changed the cart and the page refreshes, wait until the tools are back. */
  call<T = any>(name: string, input: Record<string, unknown> = {}): Promise<ToolResult<T>> {
    return callTool<T>(this.page, name, input, {
      expectReload: this.reloadMode && toolDef(name).mutating,
      waitFor: toolNames(),
    });
  }

  /** What's in the cart right now. */
  async cart() {
    const r = await this.call('get_cart');
    return r.data;
  }
}
