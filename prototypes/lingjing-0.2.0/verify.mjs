import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const destination = fileURLToPath(new URL('../../docs/design/0.2.0/verified/', import.meta.url));
await mkdir(destination, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const urls = server.resolvedUrls.local;
const channel = process.env.LINGJING_TEST_BROWSER;
const browser = await chromium.launch(channel ? { channel } : {});
const reports = [];
try {
  for (const viewport of [{ width: 1100, height: 700 }, { width: 900, height: 700 }]) {
    const tag = viewport.width + 'x' + viewport.height;
    const page = await browser.newPage({ viewport });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const screens = [];
    const getButton = (name) => page.getByRole('button', { name, exact: true });
    const capture = async (screen) => {
      await page.evaluate(() => Promise.all(Array.from(document.images, (image) => image.decode())));
      const { width, scrollWidth } = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      assert.ok(scrollWidth <= width, screen + ' has horizontal overflow');
      await page.screenshot({ path: destination + screen + '-' + tag + '.png', animations: 'disabled' });
      screens.push(screen);
    };

    await page.goto(urls[0]);
    await page.getByRole('heading', { name: '工作台', exact: true }).waitFor();
    await capture('workspace');
    await getButton('加入会议').click();
    assert.match(await page.getByRole('alert').innerText(), /会议号/);
    await getButton('发起会议').click();
    await page.getByRole('heading', { name: '会前检查', exact: true }).waitFor();
    await capture('preflight');
    assert.equal(await page.getByRole('radio', { name: /局域网直连/ }).isChecked(), true);
    const serverMode = page.getByRole('radio', { name: /服务会议/ });
    await serverMode.check();
    await getButton('进入会场').click();
    assert.match(await page.locator('.meeting-identity').innerText(), /服务会议/);
    await getButton('聊天').click();
    const message = '验证会场消息';
    await page.getByRole('textbox', { name: '聊天消息' }).fill(message);
    await getButton('发送').click();
    assert.equal(await page.getByText(message, { exact: true }).count(), 1);
    await capture('meeting');
    await getButton('共享').click();
    assert.equal(await page.getByLabel('会场布局').inputValue(), 'share');
    const leave = getButton('离开会议');
    const leaveBox = await leave.boundingBox();
    assert.ok(leaveBox.y >= 0 && leaveBox.y + leaveBox.height <= viewport.height, 'Leave is outside the viewport');

    // The workspace output page is opened from the active call.
    await getButton('外部输出').click();
    await page.getByRole('heading', { name: '第三方会议接入', exact: true }).waitFor();
    const fitsOutput = await page.locator('.output-preview').evaluate((card) => {
      const preview = card.querySelector('.output-stage');
      return preview.getBoundingClientRect().right <= card.getBoundingClientRect().right;
    });
    assert.ok(fitsOutput, 'Output stage overflows its card');
    await capture('output-preview');
    await page.getByRole('checkbox', { name: '参会人视频' }).uncheck();
    assert.equal(await page.locator('.output-stage .person-tile').count(), 0);
    await getButton('开始输出').click();
    assert.match(await page.getByRole('status').innerText(), /输出中/);
    await getButton('停止输出').click();
    assert.match(await page.getByRole('status').innerText(), /已停止/);
    await capture('output-stopped');

    await getButton('返回会场').click();
    await getButton('外部输出').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('button', { name: '离开会议', exact: true }).evaluate((button) => document.activeElement === button), true);
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: '工作台', exact: true }).waitFor();

    await page.goto(urls[0] + '#terminal');
    await getButton('发起通话').click();
    assert.match(await page.getByRole('alert').innerText(), /终端 IPv4/);
    await page.getByLabel('终端地址').fill('192.0.2.24');
    await getButton('发起通话').click();
    assert.equal(await getButton('挂断').count(), 1);
    await capture('terminal');
    await getButton('挂断').click();
    assert.equal(await getButton('发起通话').count(), 1);

    await page.goto(urls[0] + '#record');
    await getButton('信息卡片').click();
    assert.equal(await page.getByText('会议结论', { exact: true }).count(), 1);
    await capture('record-cards');
    assert.deepEqual(pageErrors, []);
    reports.push({ viewport, screens, pageErrors, leaveBottom: Math.round(leaveBox.y + leaveBox.height) });
    await page.close();
  }
  await writeFile(destination + 'report.json', JSON.stringify(reports, null, 2) + '\n');
  console.log('Verified two viewport sizes, 14 screenshots, meeting and output flows, H.323 and record cards.');
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
