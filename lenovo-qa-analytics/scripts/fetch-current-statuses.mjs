import { createRequire } from 'node:module';
import { resolve } from 'node:path';

export async function fetchCurrentStatuses(keys, agentPath) {
  const result = new Map();
  if (!keys.length) return result;
  const root = resolve(agentPath);
  const require = createRequire(resolve(root, 'package.json'));
  require('dotenv').config({path: resolve(root, '.env')});
  const { chromium } = require('playwright');
  const base = (process.env.JIRA_BASE_URL || 'https://jira.xpaas.lenovo.com').replace(/\/$/, '');
  const browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext({storageState:resolve(root,'.auth/jira.json')});
    for (const key of keys) {
      if (!/^(DXGWP|EPM|AGWP)-[0-9]+$/.test(key)) throw Error('Invalid ticket key');
      const response = await context.request.get(base+'/rest/api/2/issue/'+encodeURIComponent(key),{params:{fields:'status'},timeout:30000,maxRedirects:0});
      if ([401,403,404].includes(response.status())) {
        result.set(key,{currentStatus:null,statusCheckedAt:new Date().toISOString()});
        if (response.status() === 401) break;
        continue;
      }
      if (!response.ok()) throw Error('Jira status lookup HTTP '+response.status());
      const issue = await response.json();
      const status = issue.fields?.status?.name;
      if (issue.key !== key || typeof status !== 'string' || !status.trim()) throw Error('Invalid Jira status response');
      result.set(key,{currentStatus:status,statusCheckedAt:new Date().toISOString()});
    }
  } finally { await browser.close(); }
  return result;
}
