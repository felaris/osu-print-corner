// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./js/app.js";
import { ShopData } from "./js/shop-data.js";

/**
 * Describes the shop's operations as actions the agents can call. Each action wraps a
 * method the page already uses, so the assistant and the page's own buttons share one set
 * of rules. The runtime validates arguments against inputSchema before execute runs, and
 * asks the visitor to confirm "irreversible" actions first.
 */
class SiteActions {
  /**
   * The schema of a list of job lines, shared by the quote and the draft.
   *
   * :return: A JSON Schema for {id, quantity} lines.
   */
  static linesSchema() {
    return {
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
          quantity: {type: "integer", minimum: 1, maximum: 5000, description: "How many. The shop's own limits apply and the site refuses outside them."},
        },
      },
    };
  }

  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.quoteAction());
    actions.register(SiteActions.setDraftAction());
    actions.register(SiteActions.placeOrderAction());
    actions.register(SiteActions.lookUpOrderAction());
  }

  /**
   * Describe the read of the shop's prices, rules, facts and the visitor's current job.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_shop_state",
      description: "Read the price list with each item's id and quantity limits, the delivery options, the discount and delivery rules, opening hours, contact details, the job now on the page with its price, the job's version and the latest order placed. Call it before answering about prices or the job, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.getState();
  }

  /**
   * Describe the read that prices a job without touching the page.
   *
   * :return: The action definition.
   */
  static quoteAction() {
    return {
      name: "quote_job",
      description: "Price a job with the site's own rules, including the volume discount and delivery fee, without changing the page. Use it to answer 'how much would this cost' and to compare options. Returns each line, the discount, delivery and total as GHS amounts, or ok false with a reason.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lines", "fulfilment"],
        properties: {
          lines: SiteActions.linesSchema(),
          fulfilment: {type: "string", enum: ShopData.fulfilmentIds(), description: "pickup or delivery-accra."},
        },
      },
      execute: SiteActions.quote,
    };
  }

  /**
   * Price a job through the site's own pricing.
   *
   * :param args: The validated lines and fulfilment.
   * :return: The quote or a refusal.
   */
  static quote(args) {
    return App.page.quote(args.lines, args.fulfilment);
  }

  /**
   * Describe the write that sets up the visitor's job on the page.
   *
   * :return: The action definition.
   */
  static setDraftAction() {
    return {
      name: "set_job",
      description: "Replace the job on the page with these lines and this delivery choice, the way the visitor would with the page's own form. Call it only when the visitor asks you to set up or change their job. The visitor can see and undo it on the page. Returns the new state with its version, or ok false with a reason. It does not place an order.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lines", "fulfilment"],
        properties: {
          lines: SiteActions.linesSchema(),
          fulfilment: {type: "string", enum: ShopData.fulfilmentIds(), description: "pickup or delivery-accra."},
        },
      },
      execute: SiteActions.setDraft,
    };
  }

  /**
   * Set the draft through the site's own method.
   *
   * :param args: The validated lines and fulfilment.
   * :return: The new state or a refusal.
   */
  static setDraft(args) {
    return App.page.setDraft(args.lines, args.fulfilment);
  }

  /**
   * Describe the irreversible order. The visitor confirms it in a dialog first.
   *
   * :return: The action definition.
   */
  static placeOrderAction() {
    return {
      name: "place_order",
      description: "Place the order for the job now on the page. First get the visitor's name, a phone number and, for delivery, an address in Accra. In the turn you call it, first call website_get_shop_state and wait for its result: this needs its current version, and results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a stale expectedVersion. Returns the order code and total.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["customerName", "phone", "expectedVersion"],
        properties: {
          customerName: {type: "string", minLength: 1, maxLength: 80, description: "The name the visitor gave."},
          phone: {type: "string", minLength: 1, maxLength: 20, description: "The phone number the visitor gave."},
          address: {type: "string", maxLength: 160, description: "Delivery address in Accra. Needed only for delivery."},
          expectedVersion: {type: "integer", minimum: 0, description: "The latest version in this turn: from website_get_shop_state, or from a job change made after that read."},
        },
      },
      execute: SiteActions.placeOrder,
    };
  }

  /**
   * Place the order through the same method the page's own form uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The receipt, or {ok: false, reason} when the site refuses the order.
   */
  static placeOrder(args) {
    return App.page.placeOrder(args);
  }

  /**
   * Describe the read that finds an order by code and last name.
   *
   * :return: The action definition.
   */
  static lookUpOrderAction() {
    return {
      name: "look_up_order",
      description: "Find an order placed in this tab by its code and the last name on it. Returns the lines, total and status only when both match, otherwise ok false. Call it when the visitor asks about an order and gives both.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName"],
        properties: {
          code: {type: "string", minLength: 1, maxLength: 20, description: "The order code the visitor gave."},
          lastName: {type: "string", minLength: 1, maxLength: 80, description: "The last name on the order."},
        },
      },
      execute: SiteActions.lookUpOrder,
    };
  }

  /**
   * Look up an order through the site's own method.
   *
   * :param args: The validated code and last name.
   * :return: The order or a refusal.
   */
  static lookUpOrder(args) {
    return App.page.lookUpOrder(args.code, args.lastName);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
