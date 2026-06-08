/* ===========================================================
   1) Inject สคริปต์เข้า page ตั้งแต่ document_start
   =========================================================== */
const injectMainWorld = (details) => {
  if (details.frameId !== 0) return;
  chrome.scripting
    .executeScript({
      target: { tabId: details.tabId },
      files: ['inject.js'],
      injectImmediately: true,
      world: 'MAIN',
    })
    .catch(() => {});
};

chrome.webNavigation.onCommitted.addListener(injectMainWorld, {
  url: [{ hostContains: 'youtube.com' }],
});
chrome.webNavigation.onHistoryStateUpdated.addListener(injectMainWorld, {
  url: [{ hostContains: 'youtube.com' }],
});

/* ===========================================================
   2) Adblock Filter Binder
   ===========================================================
   ดึง filter list จากภายนอก แยก network rules + cosmetic rules
   แล้ว apply ผ่าน declarativeNetRequest + storage (ให้ content script ฉีด CSS)
   =========================================================== */

const FILTER_LISTS = [
  'https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_adservers.txt',
  'https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_general_block.txt',
];

const DNR_START_ID = 1000;
const DNR_MAX_RULES = 4990; // เว้นที่สำหรับ rule อื่น ๆ

const fetchText = async (url) => {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return '';
    return await res.text();
  } catch (e) {
    console.error('[YT Helper BG] fetch error', url, e);
    return '';
  }
};

const isValidDomainRule = (domain) => {
  if (!domain) return false;
  if (domain.includes('*') || domain.includes(' ')) return false;
  return domain.includes('.');
};

const parseFilterLists = (text) => {
  const networkRules = [];
  const cosmeticSelectors = new Set();
  const lines = text.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('!') || line.startsWith('[')) continue;

    // cosmetic rules (element hiding)
    const hashIdx = line.indexOf('##');
    if (hashIdx !== -1) {
      const domainsPart = line.slice(0, hashIdx);
      const selector = line.slice(hashIdx + 2);
      if (!selector) continue;
      const domains = domainsPart.split(',').map((s) => s.trim()).filter(Boolean);
      if (domains.length === 0) {
        // generic rule — ไม่ฉีด globally เพื่อป้องกันพังเว็บอื่น
        continue;
      }
      const allowed = domains.some((d) => {
        if (d.startsWith('~')) return false;
        return d === 'youtube.com' || d.endsWith('.youtube.com');
      });
      if (allowed) cosmeticSelectors.add(selector);
      continue;
    }

    // whitelist / exception rules — ข้าม
    if (line.startsWith('@@')) continue;

    // รับเฉพาะ simple ||domain^ หรือ ||domain$...
    if (!line.startsWith('||')) continue;

    // ตัด options ออก
    const dollarIdx = line.indexOf('$');
    const noOpt = dollarIdx === -1 ? line : line.slice(0, dollarIdx);

    // หยุดที่ ^ ถ้ามี
    const sepIdx = noOpt.indexOf('^');
    const domainPart = sepIdx === -1 ? noOpt.slice(2) : noOpt.slice(2, sepIdx);

    if (isValidDomainRule(domainPart)) {
      const urlFilter = sepIdx === -1 ? `||${domainPart}` : `||${domainPart}^`;
      networkRules.push(urlFilter);
    }
  }

  return { networkRules, cosmeticSelectors: Array.from(cosmeticSelectors) };
};

const applyDynamicRules = async (urlFilters) => {
  const stored = await chrome.storage.local.get('dynamicRuleIds');
  const oldIds = stored.dynamicRuleIds || [];

  const newRules = urlFilters.slice(0, DNR_MAX_RULES).map((urlFilter, idx) => ({
    id: DNR_START_ID + idx,
    priority: 1,
    action: { type: 'block' },
    condition: {
      urlFilter,
      resourceTypes: [
        'main_frame',
        'sub_frame',
        'script',
        'image',
        'stylesheet',
        'xmlhttprequest',
        'font',
        'media',
        'other',
      ],
    },
  }));

  const newIds = newRules.map((r) => r.id);

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: oldIds,
      addRules: newRules,
    });
    await chrome.storage.local.set({ dynamicRuleIds: newIds });
    console.log('[YT Helper BG] Applied dynamic rules:', newRules.length);
  } catch (e) {
    console.error('[YT Helper BG] DNR update failed', e);
  }
};

const updateFilters = async () => {
  console.log('[YT Helper BG] Updating filter lists...');
  let combinedText = '';
  for (const url of FILTER_LISTS) {
    combinedText += '\n' + (await fetchText(url));
  }
  const { networkRules, cosmeticSelectors } = parseFilterLists(combinedText);
  await applyDynamicRules(networkRules);

  const css = cosmeticSelectors.join(',\n') + ' { display: none !important; }';
  await chrome.storage.local.set({ filterCss: css, filterUpdatedAt: Date.now() });
  console.log('[YT Helper BG] Cosmetic selectors:', cosmeticSelectors.length);
};

// อัปเดต filter ตอน install / update / เปิดบราวเซอร์
chrome.runtime.onInstalled.addListener(updateFilters);
chrome.runtime.onStartup.addListener(updateFilters);

// อัปเดตทุก 24 ชั่วโมง
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'ytHelperUpdateFilters') updateFilters();
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('ytHelperUpdateFilters', { periodInMinutes: 60 * 24 });
});

// ให้ content script ขอ refresh filter ได้
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message === 'refreshFilters') {
    updateFilters().then(() => sendResponse({ ok: true })).catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
});
