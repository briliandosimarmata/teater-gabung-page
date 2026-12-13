import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium, firefox, webkit, expect } from "@playwright/test";
export async function runCMSBrowserQA({ origin, password, login, apiRequest }) {
  const results = "tests/results/cms";
  mkdirSync(results, { recursive: true });
  const form = new FormData();
  form.set(
    "file",
    new Blob([
      readFileSync(
        "tests/fixtures/media/00000000-0000-4000-8000-000000000001.png",
      ),
    ]),
    "qa-picker.png",
  );
  const uploaded = await (
    await apiRequest("/api/admin/media", "POST", form)
  ).json();
  const created = [uploaded];
  for (let i = 0; i < 24; i++) {
    const extra = new FormData();
    extra.set(
      "file",
      new Blob([
        readFileSync(
          "tests/fixtures/media/00000000-0000-4000-8000-000000000001.png",
        ),
      ]),
      "qa-page-" + i + ".png",
    );
    created.push(
      await (await apiRequest("/api/admin/media", "POST", extra)).json(),
    );
  }
  // More than one page exercises search and paging without modifying real runtime data.
  for (const [name, engine, options] of [
    [
      "chrome",
      chromium,
      {
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      },
    ],
    ["firefox", firefox, {}],
    ["webkit", webkit, {}],
  ]) {
    if (
      process.env.TEST_CMS_ENGINES &&
      !process.env.TEST_CMS_ENGINES.split(",").includes(name)
    )
      continue;
    const browser = await engine.launch({ headless: true, ...options });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    async function menu(label) {
      await page
        .getByRole("button", { name: "Buka menu admin", exact: true })
        .click();
      await page
        .getByRole("navigation", { name: "Navigasi admin mobile" })
        .getByRole("button", { name: label, exact: true })
        .click();
    }
    try {
      await page.goto(origin + "/admin/login");
      await page.getByLabel("Email atau username").fill(login);
      await page.getByLabel("Password").fill(password);
      await page.locator("form button").click();
      await expect(page.locator(".cms-heading h1")).toHaveText("Beranda");
      await page.evaluate(() =>
        window.scrollTo({
          top: document.body.scrollHeight,
          behavior: "instant",
        }),
      );
      const previous = await page.evaluate(() => scrollY);
      assert.ok(previous > 0);
      await page.getByRole("button", { name: "Buka menu admin" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.screenshot({ path: `${results}/${name}-drawer.png` });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect
        .poll(async () =>
          Math.abs((await page.evaluate(() => scrollY)) - previous),
        )
        .toBeLessThan(3);
      await expect(
        page.getByRole("button", { name: "Buka menu admin" }),
      ).toBeFocused();
      await menu("Galeri & Karya");
      await expect(page.locator("h1")).toHaveText("Galeri & Karya");
      assert.ok(
        (await page
          .locator("h1")
          .evaluate((e) => e.getBoundingClientRect().top)) < 150,
      );
      assert.match(page.url(), /bagian=works/);
      await page.reload();
      await expect(page.locator("h1")).toHaveText("Galeri & Karya");
      await page
        .getByRole("button", { name: "Tambah karya", exact: true })
        .click();
      const kind = page.getByRole("combobox", { name: "Jenis karya" });
      assert.equal(
        await kind.evaluate((e) => getComputedStyle(e).fontSize),
        "16px",
      );
      assert.ok((await kind.boundingBox()).height >= 48);
      await kind.click();
      await expect(page.getByRole("listbox")).toBeVisible();
      await page.screenshot({ path: `${results}/${name}-select.png` });
      await page.getByRole("option", { name: "Cerpen", exact: true }).click();
      await expect(kind).toHaveText("Cerpen");
      await kind.focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("listbox")).toBeVisible();
      await page.keyboard.press("Home");
      await expect(
        page.getByRole("option", { name: "Pementasan", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("End");
      await expect(
        page.getByRole("option", { name: "Musik", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(kind).toHaveText("Musik");
      await kind.click();
      await page.keyboard.press("Escape");
      await expect(kind).toBeFocused();
      await page.locator("input[name=title]").fill("Isian belum disimpan");
      await menu("Prestasi");
      await expect(page.getByRole("dialog")).toContainText("Simpan perubahan?");
      await page.getByRole("button", { name: "Tetap di sini" }).click();
      await expect(page.locator("input[name=title]")).toHaveValue(
        "Isian belum disimpan",
      );
      await menu("Prestasi");
      await page.getByRole("button", { name: "Buang perubahan" }).click();
      await expect(page.locator("h1")).toHaveText("Prestasi");
      await menu("Beranda");
      await page
        .locator("textarea[name=heroDescription]")
        .fill("x".repeat(601));
      await expect(page.locator(".cms-dirty-status")).toContainText(
        "Profil belum disimpan",
      );
      await menu("Kontak & Sosial");
      await page.getByRole("button", { name: "Simpan & lanjutkan" }).click();
      await expect(
        page.locator("textarea[name=heroDescription]"),
      ).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("h1")).toHaveText("Beranda");
      await page
        .locator("textarea[name=heroDescription]")
        .fill("Deskripsi sementara untuk QA CMS " + name);
      await expect(page.locator(".cms-dirty-status")).toContainText(
        "Profil belum disimpan",
      );
      await menu("Kontak & Sosial");
      await page.getByRole("button", { name: "Simpan & lanjutkan" }).click();
      await expect(page.locator("h1")).toHaveText("Kontak & Sosial");
      await menu("Galeri & Karya");
      await page
        .getByRole("button", { name: "Tambah karya", exact: true })
        .click();
      await page
        .getByRole("button", {
          name: "Pilih dari pustaka: Sampul karya",
          exact: true,
        })
        .click();
      await expect(page.getByRole("dialog")).toContainText(
        "Pilih Sampul karya",
      );
      await expect(page.locator(".cms-picker-grid button")).toHaveCount(24);
      await page
        .getByRole("button", { name: "Berikutnya", exact: true })
        .click();
      await expect(page.locator(".cms-picker-grid button")).toHaveCount(1);
      await page
        .getByRole("button", { name: "Sebelumnya", exact: true })
        .click();
      await page
        .getByRole("textbox", { name: "Cari nama file" })
        .fill("not-found");
      await expect(page.getByRole("dialog")).toContainText(
        "Tidak ada file yang cocok",
      );
      await page
        .getByRole("textbox", { name: "Cari nama file" })
        .fill("qa-picker");
      await page.locator(".cms-picker-grid button").click();
      await expect(page.locator("input[name=cover]")).toHaveValue(uploaded.url);
      await menu("Prestasi");
      await page.getByRole("button", { name: "Buang perubahan" }).click();
      await menu("Galeri & Karya");
      await page
        .getByRole("button", { name: "Tambah karya", exact: true })
        .click();
      for (const width of [320, 390, 600, 601, 768, 820, 1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width,
          name + " overflow " + width,
        );
        await page.evaluate(() =>
          window.scrollTo({ top: 0, behavior: "instant" }),
        );
        await page.screenshot({
          path: `${results}/${name}-${width}.png`,
          fullPage: true,
        });
        if (width <= 820) {
          await page.evaluate(() =>
            window.scrollTo({
              top: document.body.scrollHeight,
              behavior: "instant",
            }),
          );
          assert.ok(
            await page
              .getByRole("button", { name: "Buka menu admin" })
              .evaluate((e) => {
                const r = e.getBoundingClientRect();
                return r.top >= 0 && r.bottom < 80;
              }),
          );
        }
      }
      await page.setViewportSize({ width: 720, height: 500 });
      await page.screenshot({
        path: `${results}/${name}-reflow.png`,
        fullPage: true,
      });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        720,
      );
      await page.setViewportSize({ width: 390, height: 844 });
      // Deterministically simulate a shrinking VisualViewport while a field is focused.
      await page.locator("input[name=title]").focus();
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, "height", {
          configurable: true,
          value: 500,
        });
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await expect(page.locator(".cms-save-actions")).toHaveCSS(
        "visibility",
        "hidden",
      );
      await page.locator("input[name=title]").blur();
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, "height", {
          configurable: true,
          value: 844,
        });
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await expect(page.locator(".cms-save-actions")).toHaveCSS(
        "visibility",
        "visible",
      );
      await menu("Cadangkan & pulihkan");
      await expect(
        page.getByRole("heading", { name: "Cadangkan website", exact: true }),
      ).toBeVisible();
      const priorDownloads = await page
        .getByRole("link", { name: "Unduh ZIP", exact: true })
        .count();
      await page.getByRole("button", { name: "Buat cadangan ZIP" }).click();
      await expect(
        page.getByRole("link", { name: "Unduh ZIP", exact: true }),
      ).toHaveCount(priorDownloads + 1, { timeout: 30000 });
      await expect(page.locator(".cms-transfers")).toHaveAttribute(
        "aria-busy",
        "false",
      );
      await expect(
        page.getByRole("link", { name: "Unduh ZIP" }).first(),
      ).toBeVisible({ timeout: 30000 });
      await page.screenshot({
        path: `${results}/${name}-backup.png`,
        fullPage: true,
      });
      if (name === "chrome") {
        const downloadEvent = page.waitForEvent("download");
        await page
          .getByRole("link", { name: "Unduh ZIP", exact: true })
          .first()
          .click();
        const download = await downloadEvent;
        await page.locator("input[type=file]").setInputFiles({
          name: download.suggestedFilename(),
          mimeType: "application/zip",
          buffer: readFileSync(await download.path()),
        });
        await expect(
          page.getByRole("heading", {
            name: "Ringkasan pemulihan",
            exact: true,
          }),
        ).toBeVisible({ timeout: 30000 });
        await page
          .getByRole("button", { name: "Lanjutkan pemulihan", exact: true })
          .click();
        await expect(
          page.getByRole("button", {
            name: "Buat cadangan pengaman & pulihkan",
          }),
        ).toBeDisabled();
        await page
          .getByRole("textbox", { name: "Ketik PULIHKAN untuk melanjutkan" })
          .fill("PULIHKAN");
        await expect(
          page.getByRole("button", {
            name: "Buat cadangan pengaman & pulihkan",
          }),
        ).toBeEnabled();
        await page.getByRole("button", { name: "Batal", exact: true }).click();
      }
      assert.deepEqual(errors, []);
      console.log(
        "PASS: CMS " +
          name +
          " drawer, scroll/focus, unsaved guard, select keyboard, media search, responsive controls, keyboard bar and ZIP job",
      );
    } catch (error) {
      await page.screenshot({ path: `${results}/${name}-failure.png` });
      console.error(
        "CMS browser failure",
        name,
        await page.locator("main").innerText(),
      );
      throw error;
    } finally {
      await context.close();
      await browser.close();
    }
  }
  for (const item of created) {
    const result = await apiRequest("/api/admin/media/" + item.id, "DELETE");
    assert.equal(result.status, 200, await result.text());
  }
}
