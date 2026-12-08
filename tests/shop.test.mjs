// Checks the shop's pricing and page rules with the real code and a DOM stand-in.
// Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";

// The shop is spread over several pages; the stand-in document holds the three that draw
// the shop's elements, so every id the page code touches exists.
const pages = await Promise.all(["dashboard.html", "shop.html", "orders.html"].map((name) => readFile(new URL(`../${name}`, import.meta.url), "utf8")));
globalThis.document = StubDocument.fromHtml(pages.join("\n"), "http://localhost:8080/");
globalThis.Option = StubOption;
const { Pricing } = await import("../js/pricing.js");
const { ShopData } = await import("../js/shop-data.js");
const { ShopPage } = await import("../js/shop-page.js");

/** Builds a fresh page on the stand-in document. */
function freshPage() {
  const page = new ShopPage(globalThis.document);
  page.start();
  return page;
}

test("a small black and white job gets no discount and pickup is free", () => {
  const quote = Pricing.quote([{id: "doc-bw", quantity: 99}], "pickup");
  assert.equal(quote.ok, true);
  assert.equal(quote.totalPesewas, 99 * 50);
  assert.equal(quote.discountPesewas, 0);
  assert.equal(quote.total, "GHS 49.50");
});

test("100 document pages across both kinds get 10% off document lines only", () => {
  const quote = Pricing.quote([
    {id: "doc-bw", quantity: 60},
    {id: "doc-colour", quantity: 40},
    {id: "bind-spiral", quantity: 2},
  ], "pickup");
  // 60 x 0.50 + 40 x 2.00 = 110.00; 10% of that is 11.00; binding 20.00 is not discounted.
  assert.equal(quote.subtotalPesewas, 13000);
  assert.equal(quote.discountPesewas, 1100);
  assert.equal(quote.totalPesewas, 11900);
});

test("the discount starts at exactly 100 pages and not at 99", () => {
  assert.equal(Pricing.quote([{id: "doc-colour", quantity: 99}], "pickup").discountPesewas, 0);
  assert.equal(Pricing.quote([{id: "doc-colour", quantity: 100}], "pickup").discountPesewas, 2000);
});

test("delivery costs GHS 15 below GHS 300 and is free at exactly GHS 300 after discount", () => {
  const below = Pricing.quote([{id: "poster-a3", quantity: 19}], "delivery-accra");
  assert.equal(below.subtotalPesewas, 28500);
  assert.equal(below.deliveryPesewas, 1500);
  assert.equal(below.totalPesewas, 30000);
  const exact = Pricing.quote([{id: "poster-a3", quantity: 20}], "delivery-accra");
  assert.equal(exact.subtotalPesewas, 30000);
  assert.equal(exact.deliveryPesewas, 0);
  assert.equal(exact.totalPesewas, 30000);
});

test("free delivery is judged after the discount, not before", () => {
  // 150 colour pages = 300.00 before a 30.00 discount, so 270.00 after: delivery is charged.
  const quote = Pricing.quote([{id: "doc-colour", quantity: 150}], "delivery-accra");
  assert.equal(quote.subtotalPesewas, 30000);
  assert.equal(quote.discountPesewas, 3000);
  assert.equal(quote.deliveryPesewas, 1500);
  assert.equal(quote.totalPesewas, 28500);
});

test("pricing refuses unknown items, repeats, limits and fractions without pricing", () => {
  assert.equal(Pricing.quote([], "pickup").ok, false);
  assert.equal(Pricing.quote([{id: "mug", quantity: 1}], "pickup").ok, false);
  assert.equal(Pricing.quote([{id: "doc-bw", quantity: 1}, {id: "doc-bw", quantity: 2}], "pickup").ok, false);
  assert.equal(Pricing.quote([{id: "flyer-a5", quantity: 49}], "pickup").ok, false);
  assert.equal(Pricing.quote([{id: "flyer-a5", quantity: 50}], "pickup").ok, true);
  assert.equal(Pricing.quote([{id: "flyer-a5", quantity: 5001}], "pickup").ok, false);
  assert.equal(Pricing.quote([{id: "doc-bw", quantity: 1.5}], "pickup").ok, false);
  assert.equal(Pricing.quote([{id: "doc-bw", quantity: 1}], "courier").ok, false);
});

test("money is shown with two digits for pesewas", () => {
  assert.equal(ShopData.money(5), "GHS 0.05");
  assert.equal(ShopData.money(100), "GHS 1.00");
  assert.equal(ShopData.money(123456), "GHS 1,234.56");
});

test("setting the draft changes the version and a refused draft changes nothing", () => {
  const page = freshPage();
  const start = page.getState();
  const bad = page.setDraft([{id: "mug", quantity: 1}], "pickup");
  assert.equal(bad.ok, false);
  assert.deepEqual(page.getState(), start);
  const good = page.setDraft([{id: "doc-bw", quantity: 10}], "pickup");
  assert.equal(good.version, start.version + 1);
  assert.equal(good.draft.quote.totalPesewas, 500);
});

test("quoting never touches the draft or the version", () => {
  const page = freshPage();
  page.setDraft([{id: "doc-bw", quantity: 10}], "pickup");
  const before = page.getState();
  page.quote([{id: "poster-a3", quantity: 5}], "delivery-accra");
  assert.deepEqual(page.getState(), before);
});

test("adding the same item twice adds up the quantity", () => {
  const page = freshPage();
  page.addLine("doc-bw", 10);
  const state = page.addLine("doc-bw", 15);
  assert.deepEqual(state.draft.lines, [{id: "doc-bw", quantity: 25}]);
});

test("an order is refused for a stale version, an empty job, a bad name, a bad phone and a missing address", () => {
  const page = freshPage();
  const empty = page.placeOrder({customerName: "Ama Boateng", phone: "0244123456", expectedVersion: page.version});
  assert.equal(empty.ok, false);
  page.setDraft([{id: "doc-bw", quantity: 10}], "delivery-accra");
  const version = page.version;
  assert.equal(page.placeOrder({customerName: "Ama Boateng", phone: "0244123456", expectedVersion: version - 1}).field, "expectedVersion");
  assert.equal(page.placeOrder({customerName: " ", phone: "0244123456", expectedVersion: version}).field, "customerName");
  assert.equal(page.placeOrder({customerName: "Ama Boateng", phone: "12", expectedVersion: version}).field, "phone");
  assert.equal(page.placeOrder({customerName: "Ama Boateng", phone: "0244123456", expectedVersion: version}).field, "address");
  assert.equal(page.version, version);
  assert.equal(page.orders.size, 0);
});

test("a valid order stores the order, empties the draft and moves the version", () => {
  const page = freshPage();
  page.setDraft([{id: "doc-bw", quantity: 120}, {id: "bind-spiral", quantity: 3}], "pickup");
  const version = page.version;
  const receipt = page.placeOrder({customerName: "  Kofi   Mensah ", phone: "024 412 3456", expectedVersion: version});
  assert.equal(receipt.ok, true);
  // 120 x 0.50 = 60.00, 10% off = 6.00, binding 30.00: total 84.00.
  assert.equal(receipt.total, "GHS 84.00");
  assert.equal(receipt.customer, "Kofi Mensah");
  assert.equal(page.orders.size, 1);
  const after = page.getState();
  assert.deepEqual(after.draft.lines, []);
  assert.equal(after.version, version + 1);
  assert.equal(after.lastOrder.code, receipt.code);
  // The same call again is refused: the version moved and the job is empty.
  assert.equal(page.placeOrder({customerName: "Kofi Mensah", phone: "0244123456", expectedVersion: version}).ok, false);
});

test("an order can be looked up only with the right code and last name", () => {
  const page = freshPage();
  page.setDraft([{id: "poster-a3", quantity: 2}], "pickup");
  const receipt = page.placeOrder({customerName: "Kofi Mensah", phone: "0244123456", expectedVersion: page.version});
  assert.equal(page.lookUpOrder(receipt.code, "mensah").ok, true);
  assert.equal(page.lookUpOrder(receipt.code.toLowerCase(), "MENSAH").total, "GHS 30.00");
  assert.equal(page.lookUpOrder(receipt.code, "Boateng").ok, false);
  assert.equal(page.lookUpOrder("OPC-0000XX", "Mensah").ok, false);
  assert.equal(page.lookUpOrder(receipt.code, "").ok, false);
});

test("the price list on the page matches the data", () => {
  globalThis.document.getElementById("hours").textContent = "Open Monday to Saturday";
  globalThis.document.getElementById("contact").textContent = "Osu, Accra";
  const page = freshPage();
  const state = page.getState();
  assert.equal(state.products.length, ShopData.PRODUCTS.length);
  assert.ok(state.hours.length > 0);
  assert.ok(state.contact.length > 0);
});

test("the overview adds up the sample week and counts orders placed in this tab", async () => {
  const { Analytics } = await import("../js/analytics.js");
  const before = Analytics.summarise([]);
  assert.equal(before.days.length, 7);
  assert.equal(before.orders, 17);
  assert.equal(before.revenuePesewas, before.days.reduce((sum, day) => sum + day.revenuePesewas, 0));
  const page = freshPage();
  page.setDraft([{id: "doc-bw", quantity: 10}], "pickup");
  page.placeOrder({customerName: "Kofi Mensah", phone: "0244123456", expectedVersion: page.version});
  const after = Analytics.summarise([...page.orders.values()]);
  assert.equal(after.orders, before.orders + 1);
  assert.equal(after.revenuePesewas, before.revenuePesewas + 500);
  assert.equal(after.recent[0].sample, false);
  assert.equal(page.el("kpi-orders").textContent, String(after.orders));
});

test("the overview figures never show a share above 100% or a negative amount", async () => {
  const { Analytics } = await import("../js/analytics.js");
  const data = Analytics.summarise([]);
  for (const item of data.byProduct) {
    assert.ok(item.share >= 0 && item.share <= 100);
    assert.ok(item.revenuePesewas >= 0);
  }
  assert.ok(data.deliveryShare >= 0 && data.deliveryShare <= 100);
});

test("a job and orders follow the visitor to the next page of the same tab", () => {
  const store = new Map();
  globalThis.sessionStorage = {getItem: (key) => (store.has(key) ? store.get(key) : null), setItem: (key, value) => store.set(key, value)};
  try {
    const first = freshPage();
    first.setDraft([{id: "doc-bw", quantity: 10}], "pickup");
    first.placeOrder({customerName: "Kofi Mensah", phone: "0244123456", expectedVersion: first.version});
    first.setDraft([{id: "poster-a3", quantity: 2}], "delivery-accra");
    const second = freshPage();
    assert.deepEqual(second.draft, first.draft);
    assert.equal(second.version, first.version);
    assert.equal(second.orders.size, 1);
    assert.equal(second.lookUpOrder([...second.orders.keys()][0], "Mensah").ok, true);
    // The next order code continues the count instead of repeating one.
    second.placeOrder({customerName: "Ama Boateng", phone: "0244123456", address: "12 Oxford Street", expectedVersion: second.version});
    assert.equal(second.orders.size, 2);
  } finally {
    delete globalThis.sessionStorage;
  }
});

test("saved data that is not ours is ignored", () => {
  globalThis.sessionStorage = {getItem: () => '{"draft":{"lines":[{"id":"mug","quantity":1}],"fulfilment":"pickup"},"orders":[]}', setItem: () => {}};
  try {
    assert.deepEqual(freshPage().draft, {lines: [], fulfilment: "pickup"});
  } finally {
    delete globalThis.sessionStorage;
  }
});

test("every page has the same nav, marks itself current and shows hours and contact", async () => {
  const names = ["index.html", "shop.html", "orders.html", "assistant.html", "dashboard.html", "login.html"];
  for (const name of names) {
    const html = await readFile(new URL(`../${name}`, import.meta.url), "utf8");
    for (const target of ["index.html", "shop.html", "orders.html", "assistant.html"]) {
      assert.ok(html.includes(`<a href="${target}"`), `${name} lacks a link to ${target}`);
    }
    assert.ok(html.includes('id="owner-link"'), `${name} lacks the owner link`);
    assert.ok(/aria-current="page"/.test(html), `${name} does not mark itself current`);
    assert.ok(html.includes('id="hours"') && html.includes('id="contact"'), `${name} lacks the opening hours and contact`);
  }
});

test("only the owner pages are gated, and a wrong password is refused", async () => {
  const { Owner } = await import("../js/owner.js");
  const store = new Map();
  globalThis.sessionStorage = {getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k)};
  try {
    assert.equal(Owner.signIn("owner", "wrong"), false);
    assert.equal(Owner.isSignedIn(), false);
    const where = [];
    Owner.start({body: {dataset: {ownerOnly: ""}}, querySelector: () => null}, (to) => where.push(to));
    assert.deepEqual(where, ["login.html"]);
    assert.equal(Owner.signIn(" Owner ", "osu-demo-2026"), true);
    Owner.start({body: {dataset: {ownerOnly: ""}}, querySelector: () => null}, (to) => where.push(to));
    assert.deepEqual(where, ["login.html"]);
    Owner.signOut();
    assert.equal(Owner.isSignedIn(), false);
    for (const name of ["index.html", "shop.html", "orders.html", "assistant.html", "login.html"]) {
      assert.ok(!(await readFile(new URL(`../${name}`, import.meta.url), "utf8")).includes("data-owner-only"), name);
    }
    assert.ok((await readFile(new URL("../dashboard.html", import.meta.url), "utf8")).includes("data-owner-only"));
  } finally {
    delete globalThis.sessionStorage;
  }
});
