import { ShopData } from "./shop-data.js";

/**
 * Works out what a print job costs. It changes nothing, so the page, the quote read and
 * the order check all use it and always agree.
 */
export class Pricing {
  /**
   * Price a job.
   *
   * :param lines: A list of {id, quantity}.
   * :param fulfilmentId: The id of how the order reaches the customer.
   * :return: {ok: true, ...} with each line, the subtotal, the discount, delivery and the
   *   total, or {ok: false, reason, field} when the job is refused.
   */
  static quote(lines, fulfilmentId) {
    const check = Pricing.checkLines(lines);
    if (!check.ok) {
      return check;
    }
    const option = ShopData.fulfilment(fulfilmentId);
    if (!option) {
      return {ok: false, reason: "Choose pick up or delivery within Accra.", field: "fulfilment"};
    }
    const priced = lines.map(Pricing.priceLine);
    const subtotal = priced.reduce((sum, line) => sum + line.lineTotalPesewas, 0);
    const pages = priced.filter((line) => line.document).reduce((sum, line) => sum + line.quantity, 0);
    const documentTotal = priced.filter((line) => line.document).reduce((sum, line) => sum + line.lineTotalPesewas, 0);
    let discount = 0;
    let discountNote = "No volume discount.";
    if (pages >= ShopData.DISCOUNT_FROM_PAGES) {
      discount = Math.round(documentTotal * ShopData.DISCOUNT_PERCENT / 100);
      discountNote = `${ShopData.DISCOUNT_PERCENT}% off ${pages} document pages.`;
    }
    const afterDiscount = subtotal - discount;
    let delivery = option.pricePesewas;
    let deliveryNote = option.name;
    if (option.pricePesewas > 0 && afterDiscount >= ShopData.FREE_DELIVERY_FROM_PESEWAS) {
      delivery = 0;
      deliveryNote = `${option.name}, free because the order is ${ShopData.money(ShopData.FREE_DELIVERY_FROM_PESEWAS)} or more`;
    }
    const total = afterDiscount + delivery;
    return {
      ok: true,
      fulfilment: option.id,
      lines: priced.map(Pricing.showLine),
      subtotalPesewas: subtotal,
      subtotal: ShopData.money(subtotal),
      discountPesewas: discount,
      discount: ShopData.money(discount),
      discountNote: discountNote,
      deliveryPesewas: delivery,
      delivery: ShopData.money(delivery),
      deliveryNote: deliveryNote,
      totalPesewas: total,
      total: ShopData.money(total),
    };
  }

  /**
   * Check the list of lines before pricing: known products, whole quantities within each
   * product's limits, and no product twice.
   *
   * :param lines: A list of {id, quantity}.
   * :return: {ok: true}, or {ok: false, reason, field}.
   */
  static checkLines(lines) {
    if (!Array.isArray(lines) || lines.length === 0) {
      return {ok: false, reason: "Add at least one item to the job.", field: "lines"};
    }
    const seen = new Set();
    for (const line of lines) {
      const product = ShopData.product(line && line.id);
      if (!product) {
        return {ok: false, reason: "That item is not on the price list.", field: "lines"};
      }
      if (seen.has(product.id)) {
        return {ok: false, reason: `${product.name} appears twice. Give it once with the full quantity.`, field: "lines"};
      }
      seen.add(product.id);
      if (!Number.isInteger(line.quantity)) {
        return {ok: false, reason: `Give a whole number of ${product.unit}s for ${product.name}.`, field: "lines"};
      }
      if (line.quantity < product.minQuantity || line.quantity > product.maxQuantity) {
        return {
          ok: false,
          reason: `${product.name} is sold from ${product.minQuantity} to ${product.maxQuantity} ${product.unit}s.`,
          field: "lines",
        };
      }
    }
    return {ok: true};
  }

  /**
   * Price one line at the product's unit price.
   *
   * :param line: {id, quantity}.
   * :return: The line with its product facts and its total.
   */
  static priceLine(line) {
    const product = ShopData.product(line.id);
    return {
      id: product.id,
      name: product.name,
      unit: product.unit,
      document: product.document,
      quantity: line.quantity,
      unitPricePesewas: product.pricePesewas,
      lineTotalPesewas: product.pricePesewas * line.quantity,
    };
  }

  /**
   * Add readable amounts to a priced line and drop what only the pricing needs.
   *
   * :param line: A priced line.
   * :return: The line as the page and the assistant show it.
   */
  static showLine(line) {
    return {
      id: line.id,
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: ShopData.money(line.unitPricePesewas),
      lineTotalPesewas: line.lineTotalPesewas,
      lineTotal: ShopData.money(line.lineTotalPesewas),
    };
  }
}
