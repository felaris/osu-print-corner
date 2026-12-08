// The actions this site shares with other agent sites, through its action bridge.
// When another site's assistant calls this site's network, the bridge loads this file in a
// hidden frame on this site's origin, which has no page. It shares two reads that return
// only what the public page shows: the price list with its rules, and a price quote. It
// shares no write and nothing about any visitor's job or orders.
import { Pricing } from "../js/pricing.js";
import { ShopData } from "../js/shop-data.js";

/**
 * Shares this site's public reads with the agent sites that call its network.
 */
class BridgeActions {
  /**
   * Every site on the web may call these reads: they return only the public price list,
   * its rules and quotes worked out from them.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.quoteAction());
  }

  /**
   * Describe the shared read of the price list and rules.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_shop_state",
      description: "Read the price list with each item's id and quantity limits, the delivery options and the discount and delivery rules. Changes nothing. Call it before answering about prices.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: BridgeActions.readState,
    };
  }

  /**
   * Read the public price list and rules.
   *
   * :return: The price list, delivery options and rules.
   */
  static readState() {
    return {
      shop: "Osu Print Corner (a demo shop; every price is invented)",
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
    };
  }

  /**
   * Describe the shared read that prices a job.
   *
   * :return: The action definition.
   */
  static quoteAction() {
    return {
      name: "quote_job",
      description: "Price a job with the shop's own rules, including the volume discount and delivery fee. Changes nothing. Returns each line and the total as GHS amounts, or ok false with a reason.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lines", "fulfilment"],
        properties: {
          lines: {
            type: "array",
            minItems: 1,
            maxItems: ShopData.PRODUCTS.length,
            description: "The job: each item once, with its full quantity.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "quantity"],
              properties: {
                id: {type: "string", enum: ShopData.productIds(), description: "Item id from website_get_shop_state."},
                quantity: {type: "integer", minimum: 1, maximum: 5000, description: "How many."},
              },
            },
          },
          fulfilment: {type: "string", enum: ShopData.fulfilmentIds(), description: "pickup or delivery-accra."},
        },
      },
      execute: BridgeActions.quote,
    };
  }

  /**
   * Price a job with the shop's own pricing.
   *
   * :param args: The validated lines and fulfilment.
   * :return: The quote or a refusal.
   */
  static quote(args) {
    return Pricing.quote(args.lines, args.fulfilment);
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
