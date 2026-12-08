/**
 * The shop's catalogue and rules. Every price is invented for this demo and is in
 * pesewas (100 pesewas = GHS 1), so no sum is ever a rounding error.
 */
export class ShopData {
  /** The things the shop prints or sells. */
  static PRODUCTS = [
    {id: "doc-bw", name: "Black and white document print, A4", unit: "page", pricePesewas: 50, minQuantity: 1, maxQuantity: 2000, document: true},
    {id: "doc-colour", name: "Colour document print, A4", unit: "page", pricePesewas: 200, minQuantity: 1, maxQuantity: 2000, document: true},
    {id: "poster-a3", name: "Colour poster, A3", unit: "poster", pricePesewas: 1500, minQuantity: 1, maxQuantity: 100, document: false},
    {id: "flyer-a5", name: "Colour flyer, A5", unit: "flyer", pricePesewas: 120, minQuantity: 50, maxQuantity: 5000, document: false},
    {id: "bind-spiral", name: "Spiral binding", unit: "binding", pricePesewas: 1000, minQuantity: 1, maxQuantity: 200, document: false},
  ];

  /** How an order reaches the customer. */
  static FULFILMENT = [
    {id: "pickup", name: "Pick up at the shop", pricePesewas: 0},
    {id: "delivery-accra", name: "Delivery within Accra", pricePesewas: 1500},
  ];

  /** Document pages (black and white plus colour) at which the volume discount starts. */
  static DISCOUNT_FROM_PAGES = 100;

  /** The volume discount, in percent, taken off document print lines only. */
  static DISCOUNT_PERCENT = 10;

  /** The order total after discount at which delivery in Accra becomes free. */
  static FREE_DELIVERY_FROM_PESEWAS = 30000;

  /** The rules in words, for the page and for the assistant's read of the shop. */
  static RULES = [
    "Prices are in Ghana cedis (GHS). All prices on this site are invented for this demo.",
    "Orders of 100 or more document pages (black and white plus colour together) get 10% off the document print lines.",
    "Delivery within Accra is GHS 15.00, and free when the order is GHS 300.00 or more after any discount.",
    "Flyers are sold from 50 upwards.",
    "Payment is made at pickup or on delivery. This demo takes no payment.",
  ];

  /**
   * Find a product by id.
   *
   * :param id: The product id.
   * :return: The product, or undefined.
   */
  static product(id) {
    return ShopData.PRODUCTS.find((item) => item.id === id);
  }

  /**
   * Find a fulfilment option by id.
   *
   * :param id: The option id.
   * :return: The option, or undefined.
   */
  static fulfilment(id) {
    return ShopData.FULFILMENT.find((item) => item.id === id);
  }

  /**
   * List every product id, for schemas that must not accept an invented item.
   *
   * :return: The ids.
   */
  static productIds() {
    return ShopData.PRODUCTS.map((item) => item.id);
  }

  /**
   * List every fulfilment id.
   *
   * :return: The ids.
   */
  static fulfilmentIds() {
    return ShopData.FULFILMENT.map((item) => item.id);
  }

  /**
   * Show an amount in pesewas the way the page does.
   *
   * :param pesewas: A whole number of pesewas.
   * :return: Text such as "GHS 12.50".
   */
  static money(pesewas) {
    const cedis = Math.floor(pesewas / 100);
    const rest = String(pesewas % 100).padStart(2, "0");
    return `GHS ${cedis.toLocaleString("en-US")}.${rest}`;
  }
}
