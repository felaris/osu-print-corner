import { Analytics } from "./analytics.js";
import { Pricing } from "./pricing.js";
import { ShopData } from "./shop-data.js";

/**
 * The shop page: the price list, the job being put together (the draft), the order
 * placed from it and the order look-up. The page's own buttons and the assistant's
 * actions call the same methods, so both follow one set of rules.
 */
export class ShopPage {
  /**
   * Create the page.
   *
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    /** The draft job: lines of {id, quantity} and how it reaches the customer. */
    this.draft = {lines: [], fulfilment: "pickup"};
    /** Goes up on every change to the draft and on every order, so a stale call is refused. */
    this.version = 0;
    /** Orders placed in this tab, by code. Nothing is stored anywhere else. */
    this.orders = new Map();
    this.lastOrderCode = null;
    this.orderCounter = 0;
  }

  /** Show the price list, fill the selects, connect the buttons and draw the draft. */
  start() {
    this.renderCatalog();
    this.fillSelects();
    this.bind();
    this.renderDraft();
    this.renderAnalytics();
  }

  /**
   * Find an element by id.
   *
   * :param id: The id without "#".
   * :return: The element.
   */
  el(id) {
    return this.doc.querySelector(`#${id}`);
  }

  // ---- What the assistant reads -------------------------------------------------

  /**
   * Give the shop's prices, rules, facts, the draft and the latest order, as plain data.
   *
   * :return: A fresh copy, so no caller can change the page by editing it.
   */
  getState() {
    const draftQuote = this.draft.lines.length ? Pricing.quote(this.draft.lines, this.draft.fulfilment) : null;
    const last = this.lastOrderCode ? this.orders.get(this.lastOrderCode) : null;
    return {
      shop: "Osu Print Corner (a demo shop; every price and order here is invented)",
      hours: this.fact("hours"),
      contact: this.fact("contact"),
      products: ShopData.PRODUCTS.map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
        price: ShopData.money(item.pricePesewas),
        from: item.minQuantity,
        upTo: item.maxQuantity,
      })),
      fulfilment: ShopData.FULFILMENT.map((item) => ({id: item.id, name: item.name, price: ShopData.money(item.pricePesewas)})),
      rules: [...ShopData.RULES],
      draft: {
        lines: this.draft.lines.map((line) => ({id: line.id, quantity: line.quantity})),
        fulfilment: this.draft.fulfilment,
        quote: draftQuote && draftQuote.ok ? draftQuote : null,
      },
      version: this.version,
      lastOrder: last ? {code: last.code, total: last.total, fulfilment: last.fulfilment} : null,
    };
  }

  /**
   * Read a fact that only the page's HTML holds.
   *
   * :param id: The element's id.
   * :return: Its text, or an empty string.
   */
  fact(id) {
    const node = this.el(id);
    return node && node.textContent ? node.textContent.trim() : "";
  }

  /**
   * Price a job without touching the draft.
   *
   * :param lines: A list of {id, quantity}.
   * :param fulfilment: The fulfilment id.
   * :return: The quote, or {ok: false, reason, field}.
   */
  quote(lines, fulfilment) {
    return Pricing.quote(lines, fulfilment);
  }

  // ---- Changing the draft -------------------------------------------------------

  /**
   * Replace the draft job. The visitor can undo it on the page.
   *
   * :param lines: The new lines, {id, quantity}.
   * :param fulfilment: The fulfilment id.
   * :return: The new state, or {ok: false, reason, field} with the draft unchanged.
   */
  setDraft(lines, fulfilment) {
    const quote = Pricing.quote(lines, fulfilment);
    if (!quote.ok) {
      return quote;
    }
    this.draft = {lines: lines.map((line) => ({id: line.id, quantity: line.quantity})), fulfilment: fulfilment};
    this.version += 1;
    this.renderDraft();
    return this.getState();
  }

  /**
   * Add a quantity of one product to the draft, keeping the other lines.
   *
   * :param id: The product id.
   * :param quantity: How many to add.
   * :return: The new state, or a refusal.
   */
  addLine(id, quantity) {
    const lines = this.draft.lines.map((line) => ({id: line.id, quantity: line.quantity}));
    const existing = lines.find((line) => line.id === id);
    if (existing && Number.isInteger(quantity)) {
      existing.quantity += quantity;
    } else {
      lines.push({id: id, quantity: quantity});
    }
    return this.setDraft(lines, this.draft.fulfilment);
  }

  /**
   * Take one product out of the draft.
   *
   * :param id: The product id.
   * :return: The new state, or a refusal.
   */
  removeLine(id) {
    const lines = this.draft.lines.filter((line) => line.id !== id);
    if (lines.length === 0) {
      this.draft = {lines: [], fulfilment: this.draft.fulfilment};
      this.version += 1;
      this.renderDraft();
      return this.getState();
    }
    return this.setDraft(lines, this.draft.fulfilment);
  }

  // ---- Placing and finding orders -------------------------------------------------

  /**
   * Check an order without changing anything. The order operation runs this first, and
   * so does the confirmation dialog, so the visitor never confirms a call that would fail.
   *
   * :param args: customerName, phone, address (needed for delivery) and expectedVersion.
   * :return: {ok: true, quote, customer} or {ok: false, reason, field}.
   */
  checkOrder(args) {
    if (args.expectedVersion !== this.version) {
      return {ok: false, reason: "The job changed after you looked at it. Read it again before ordering.", field: "expectedVersion"};
    }
    if (this.draft.lines.length === 0) {
      return {ok: false, reason: "The job is empty. Add at least one item first.", field: "lines"};
    }
    const name = String(args.customerName || "").trim().replace(/\s+/g, " ");
    if (name.length < 2) {
      return {ok: false, reason: "Give the name for the order.", field: "customerName"};
    }
    const phone = String(args.phone || "").replace(/[\s-]/g, "");
    if (!/^\+?\d{9,13}$/.test(phone)) {
      return {ok: false, reason: "Give a phone number with 9 to 13 digits so the shop can reach you.", field: "phone"};
    }
    const address = String(args.address || "").trim();
    if (this.draft.fulfilment === "delivery-accra" && address.length < 5) {
      return {ok: false, reason: "Delivery needs an address in Accra.", field: "address"};
    }
    const quote = Pricing.quote(this.draft.lines, this.draft.fulfilment);
    if (!quote.ok) {
      return quote;
    }
    return {ok: true, quote: quote, customer: {name: name, phone: phone, address: address || "Pick up at the shop"}};
  }

  /**
   * Place the order for the current draft.
   *
   * :param args: customerName, phone, address and expectedVersion.
   * :return: The receipt, or {ok: false, reason, field} with nothing changed.
   */
  placeOrder(args) {
    const check = this.checkOrder(args);
    if (!check.ok) {
      return check;
    }
    this.orderCounter += 1;
    const code = `OPC-${String(1000 + this.orderCounter)}${ShopPage.letters(this.orderCounter)}`;
    const order = {
      code: code,
      customer: check.customer,
      quote: check.quote,
      total: check.quote.total,
      fulfilment: check.quote.fulfilment,
    };
    this.orders.set(code, order);
    this.lastOrderCode = code;
    this.draft = {lines: [], fulfilment: "pickup"};
    this.version += 1;
    this.renderDraft();
    this.renderOrder(order);
    this.renderAnalytics();
    return {ok: true, code: code, total: order.total, lines: order.quote.lines, fulfilment: order.quote.deliveryNote, customer: order.customer.name};
  }

  /**
   * Find one of this tab's orders. It answers only when the code and the last name match.
   *
   * :param code: The order code.
   * :param lastName: The last word of the name on the order.
   * :return: The order's lines and total, or {ok: false, reason}.
   */
  lookUpOrder(code, lastName) {
    const order = this.orders.get(String(code || "").trim().toUpperCase());
    const last = String(lastName || "").trim().toLowerCase();
    const expected = order ? order.customer.name.split(" ").pop().toLowerCase() : "";
    if (!order || !last || last !== expected) {
      return {ok: false, reason: "No order matches that code and last name in this tab.", field: "code"};
    }
    return {
      ok: true,
      code: order.code,
      customer: order.customer.name,
      lines: order.quote.lines,
      delivery: order.quote.deliveryNote,
      total: order.total,
      status: "Received. The shop will call to confirm. This is a demo, so nothing is printed.",
    };
  }

  /**
   * Make a short suffix of letters from a number, so codes are not simply counted.
   *
   * :param number: A positive integer.
   * :return: Two upper-case letters.
   */
  static letters(number) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    return alphabet[(number * 7) % alphabet.length] + alphabet[(number * 11 + 3) % alphabet.length];
  }

  // ---- Drawing the page ----------------------------------------------------------

  /** Draw the price list. */
  renderCatalog() {
    const body = this.el("catalog-body");
    body.replaceChildren(...ShopData.PRODUCTS.map((item) => this.row([
      item.name,
      ShopData.money(item.pricePesewas),
      `per ${item.unit}`,
      `${item.minQuantity} to ${item.maxQuantity}`,
    ])));
  }

  /** Fill the product and delivery selects from the data. */
  fillSelects() {
    const product = this.el("product-select");
    product.replaceChildren(...ShopData.PRODUCTS.map((item) => this.option(item.id, item.name)));
    const fulfilment = this.el("fulfilment-select");
    fulfilment.replaceChildren(...ShopData.FULFILMENT.map((item) => this.option(item.id, `${item.name} (${ShopData.money(item.pricePesewas)})`)));
  }

  /** Draw the draft job and its price. */
  renderDraft() {
    const body = this.el("draft-body");
    const empty = this.el("draft-empty");
    const summary = this.el("draft-summary");
    this.el("fulfilment-select").value = this.draft.fulfilment;
    if (this.draft.lines.length === 0) {
      body.replaceChildren();
      empty.hidden = false;
      summary.textContent = "";
      return;
    }
    empty.hidden = true;
    const quote = Pricing.quote(this.draft.lines, this.draft.fulfilment);
    body.replaceChildren(...quote.lines.map((line) => {
      const button = this.doc.createElement("button");
      button.type = "button";
      button.textContent = `Remove ${line.name}`;
      button.addEventListener("click", () => this.removeLine(line.id));
      return this.row([line.name, String(line.quantity), line.lineTotal, button]);
    }));
    summary.textContent = `Items ${quote.subtotal}. ${quote.discountNote} Discount ${quote.discount}. ${quote.deliveryNote}: ${quote.delivery}. Total ${quote.total}.`;
  }

  /** Draw the overview: figures, the daily revenue bars, what sells and the recent orders. */
  renderAnalytics() {
    const data = Analytics.summarise([...this.orders.values()]);
    const set = (id, text) => { this.el(id).textContent = text; };
    const money = ShopData.money;
    const today = data.days[data.days.length - 1];
    set("kpi-revenue", money(data.revenuePesewas));
    set("kpi-today", `Today ${money(today.revenuePesewas)} from ${today.orders} ${today.orders === 1 ? "order" : "orders"}`);
    set("kpi-orders", String(data.orders));
    set("kpi-orders-sub", data.tabOrders ? `${data.tabOrders} placed in this tab` : "Place one to see it here");
    set("kpi-pages", data.pages.toLocaleString("en-GH"));
    set("kpi-average", money(data.averagePesewas));
    set("kpi-delivery", `${data.deliveryShare}% of orders delivered`);
    const top = data.byProduct[0];
    set("insight-figure", `${top.share}%`);
    set("insight-text", `of revenue comes from ${top.name.split(",")[0].toLowerCase()}s. ${data.freeDeliveryOrders} of the ${data.orders} orders earned free delivery by reaching GHS 300.`);
    const peak = Math.max(...data.days.map((day) => day.revenuePesewas), 1);
    set("revenue-sub", `Busiest day ${data.days.reduce((a, b) => (b.revenuePesewas > a.revenuePesewas ? b : a)).label}`);
    this.el("revenue-chart").replaceChildren(...data.days.map((day) => {
      const column = this.doc.createElement("div");
      column.className = "bar-col";
      const value = this.doc.createElement("span");
      value.className = "bar-value";
      value.textContent = money(day.revenuePesewas).replace("GHS ", "");
      const bar = this.doc.createElement("div");
      bar.className = day.label === "Today" ? "bar now" : "bar";
      bar.setAttribute("style", `height:${Math.max(6, Math.round((day.revenuePesewas * 100) / peak))}%`);
      const label = this.doc.createElement("span");
      label.className = "bar-label";
      label.textContent = day.label;
      column.append(value, bar, label);
      return column;
    }));
    this.el("product-bars").replaceChildren(...data.byProduct.slice(0, 3).map((item) => {
      const entry = this.doc.createElement("li");
      const name = this.doc.createElement("span");
      name.className = "meter-name";
      name.textContent = item.name.split(",")[0];
      const amount = this.doc.createElement("span");
      amount.className = "meter-amount";
      amount.textContent = money(item.revenuePesewas);
      const track = this.doc.createElement("div");
      track.className = "meter";
      const fill = this.doc.createElement("div");
      fill.setAttribute("style", `width:${item.share}%`);
      track.append(fill);
      entry.append(name, amount, track);
      return entry;
    }));
    this.el("recent-body").replaceChildren(...data.recent.map((entry) => this.row([
      entry.code, entry.name, entry.fulfilment, entry.total, entry.sample ? "Sample" : "This tab",
    ])));
  }

  /**
   * Show the order just placed.
   *
   * :param order: The stored order.
   */
  renderOrder(order) {
    this.el("order-error").textContent = "";
    this.el("order-result").textContent = `Order ${order.code} received for ${order.customer.name}. Total ${order.total}. ${order.quote.deliveryNote}. Pay at pickup or on delivery. This is a demo: nothing will be printed.`;
  }

  /**
   * Build a table row of text cells.
   *
   * :param values: The cell contents: text, or an element such as a button.
   * :return: The row.
   */
  row(values) {
    const row = this.doc.createElement("tr");
    for (const value of values) {
      const cell = this.doc.createElement("td");
      if (typeof value === "string") {
        cell.textContent = value;
      } else {
        cell.append(value);
      }
      row.append(cell);
    }
    return row;
  }

  /**
   * Build one select option.
   *
   * :param value: The option's value.
   * :param label: The text shown.
   * :return: The option element.
   */
  option(value, label) {
    const option = this.doc.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }

  // ---- The page's own buttons -----------------------------------------------------

  /** Connect the forms to the same methods the assistant calls. */
  bind() {
    this.el("draft-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitAddForm();
    });
    this.el("fulfilment-select").addEventListener("change", () => this.changeFulfilment());
    this.el("order-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitOrderForm();
    });
    this.el("lookup-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitLookupForm();
    });
  }

  /** Add the chosen product and quantity to the draft, showing any refusal. */
  submitAddForm() {
    const quantity = Number(this.el("quantity").value);
    const result = this.addLine(this.el("product-select").value, quantity);
    this.el("draft-error").textContent = result.ok === false ? result.reason : "";
  }

  /** Change how the draft reaches the customer, showing any refusal. */
  changeFulfilment() {
    const value = this.el("fulfilment-select").value;
    if (this.draft.lines.length === 0) {
      this.draft = {lines: [], fulfilment: value};
      return;
    }
    const result = this.setDraft(this.draft.lines, value);
    this.el("draft-error").textContent = result.ok === false ? result.reason : "";
  }

  /** Place the order from the order form, showing any refusal. */
  submitOrderForm() {
    const result = this.placeOrder({
      customerName: this.el("customer-name").value,
      phone: this.el("customer-phone").value,
      address: this.el("customer-address").value,
      expectedVersion: this.version,
    });
    if (result.ok === false) {
      this.el("order-error").textContent = result.reason;
    }
  }

  /** Look up an order from the look-up form. */
  submitLookupForm() {
    const result = this.lookUpOrder(this.el("lookup-code").value, this.el("lookup-name").value);
    this.el("lookup-error").textContent = result.ok === false ? result.reason : "";
    this.el("lookup-result").textContent = result.ok === false
      ? ""
      : `${result.code} for ${result.customer}: total ${result.total}. ${result.status}`;
  }
}
