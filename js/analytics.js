import { Pricing } from "./pricing.js";
import { ShopData } from "./shop-data.js";

/**
 * The shop's numbers: revenue, orders, pages printed, what sells and how orders are
 * delivered. A made-up sample week is always included so the dashboard is never empty;
 * orders placed in this tab are added to the last day ("Today"). Everything is worked out
 * from the same prices as the shop itself, in whole pesewas.
 */
export class Analytics {
  /** Seven days of invented orders. Each order is {code, name, lines, fulfilment}. */
  static SAMPLE_DAYS = [
    {label: "Wed", orders: [
      {code: "OPC-0961KD", name: "Esi Owusu", lines: [{id: "doc-bw", quantity: 80}], fulfilment: "pickup"},
      {code: "OPC-0962MF", name: "Yaw Darko", lines: [{id: "flyer-a5", quantity: 200}], fulfilment: "delivery-accra"},
    ]},
    {label: "Thu", orders: [
      {code: "OPC-0963NH", name: "Akua Mensah", lines: [{id: "doc-colour", quantity: 40}, {id: "bind-spiral", quantity: 2}], fulfilment: "pickup"},
      {code: "OPC-0964PK", name: "Kojo Asare", lines: [{id: "poster-a3", quantity: 6}], fulfilment: "delivery-accra"},
      {code: "OPC-0965QL", name: "Nana Adjei", lines: [{id: "doc-bw", quantity: 30}], fulfilment: "pickup"},
    ]},
    {label: "Fri", orders: [
      {code: "OPC-0966RM", name: "Efua Quaye", lines: [{id: "doc-bw", quantity: 240}, {id: "bind-spiral", quantity: 4}], fulfilment: "delivery-accra"},
      {code: "OPC-0967SN", name: "Kwame Boateng", lines: [{id: "flyer-a5", quantity: 500}], fulfilment: "pickup"},
    ]},
    {label: "Sat", orders: [
      {code: "OPC-0968TP", name: "Abena Tetteh", lines: [{id: "poster-a3", quantity: 12}], fulfilment: "delivery-accra"},
      {code: "OPC-0969UQ", name: "Selorm Kumi", lines: [{id: "doc-colour", quantity: 120}], fulfilment: "pickup"},
      {code: "OPC-0970VR", name: "Mawuli Dzane", lines: [{id: "doc-bw", quantity: 60}], fulfilment: "pickup"},
      {code: "OPC-0971WS", name: "Adwoa Frimpong", lines: [{id: "flyer-a5", quantity: 100}], fulfilment: "pickup"},
    ]},
    {label: "Mon", orders: [
      {code: "OPC-0972XT", name: "Kofi Annan Jr", lines: [{id: "doc-bw", quantity: 150}, {id: "bind-spiral", quantity: 3}], fulfilment: "pickup"},
      {code: "OPC-0973YU", name: "Ama Serwaa", lines: [{id: "poster-a3", quantity: 3}], fulfilment: "pickup"},
    ]},
    {label: "Tue", orders: [
      {code: "OPC-0974ZV", name: "Daniel Okai", lines: [{id: "doc-colour", quantity: 25}], fulfilment: "pickup"},
      {code: "OPC-0975AW", name: "Hannah Lamptey", lines: [{id: "flyer-a5", quantity: 300}, {id: "poster-a3", quantity: 4}], fulfilment: "delivery-accra"},
      {code: "OPC-0976BX", name: "Samuel Ofori", lines: [{id: "doc-bw", quantity: 45}], fulfilment: "pickup"},
    ]},
    {label: "Today", orders: [
      {code: "OPC-0977CY", name: "Joyce Ankrah", lines: [{id: "doc-bw", quantity: 100}, {id: "doc-colour", quantity: 10}], fulfilment: "pickup"},
    ]},
  ];

  /**
   * Price a stored sample order with the shop's own rules.
   *
   * :param order: A sample order.
   * :return: {code, name, quote, sample: true}.
   */
  static priceSample(order) {
    return {code: order.code, name: order.name, quote: Pricing.quote(order.lines, order.fulfilment), sample: true};
  }

  /**
   * Work out the dashboard's numbers.
   *
   * :param tabOrders: Orders placed in this tab, oldest first. Each has code, customer.name
   *     and quote (a priced quote with lines, totalPesewas and fulfilment).
   * :param recentCount: How many recent orders to list.
   * :return: {days, revenuePesewas, orders, pages, averagePesewas, deliveryShare,
   *     freeDeliveryOrders, byProduct, recent, tabOrders}. Pesewas are whole numbers.
   */
  static summarise(tabOrders, recentCount = 8) {
    const days = Analytics.SAMPLE_DAYS.map((day) => ({
      label: day.label,
      entries: day.orders.map((order) => Analytics.priceSample(order)),
    }));
    const today = days[days.length - 1];
    for (const order of tabOrders) {
      today.entries.push({code: order.code, name: order.customer.name, quote: order.quote, sample: false});
    }
    const all = days.flatMap((day) => day.entries);
    const revenue = all.reduce((sum, entry) => sum + entry.quote.totalPesewas, 0);
    const byId = new Map(ShopData.PRODUCTS.map((item) => [item.id, 0]));
    let pages = 0;
    let delivered = 0;
    let freeDelivery = 0;
    for (const entry of all) {
      for (const line of entry.quote.lines) {
        byId.set(line.id, byId.get(line.id) + line.lineTotalPesewas);
        if (ShopData.product(line.id).document) {
          pages += line.quantity;
        }
      }
      if (entry.quote.fulfilment === "delivery-accra") {
        delivered += 1;
        if (entry.quote.deliveryPesewas === 0) {
          freeDelivery += 1;
        }
      }
    }
    const productRevenue = [...byId.values()].reduce((sum, value) => sum + value, 0);
    return {
      days: days.map((day) => ({
        label: day.label,
        revenuePesewas: day.entries.reduce((sum, entry) => sum + entry.quote.totalPesewas, 0),
        orders: day.entries.length,
      })),
      revenuePesewas: revenue,
      orders: all.length,
      pages: pages,
      averagePesewas: all.length ? Math.round(revenue / all.length) : 0,
      deliveryShare: all.length ? Math.round((delivered * 100) / all.length) : 0,
      freeDeliveryOrders: freeDelivery,
      byProduct: ShopData.PRODUCTS.map((item) => ({
        id: item.id,
        name: item.name,
        revenuePesewas: byId.get(item.id),
        share: productRevenue ? Math.round((byId.get(item.id) * 100) / productRevenue) : 0,
      })).sort((a, b) => b.revenuePesewas - a.revenuePesewas),
      recent: all.slice().reverse().slice(0, recentCount).map((entry) => ({
        code: entry.code,
        name: entry.name,
        total: ShopData.money(entry.quote.totalPesewas),
        fulfilment: entry.quote.fulfilment === "delivery-accra" ? "Delivery" : "Pickup",
        sample: entry.sample,
      })),
      tabOrders: tabOrders.length,
    };
  }
}
