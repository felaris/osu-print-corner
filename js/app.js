import { Owner } from "./owner.js";
import { ShopPage } from "./shop-page.js";

/**
 * Starts the shop page. index.html loads this module.
 *
 * App.page is the running page. The assistant's actions and its confirmation dialog use
 * it too, so they share the draft job, the orders and the forms.
 */
export class App {
  /** The running shop page, set when this module loads. */
  static page = null;

  /**
   * Create the page and connect it to the document.
   *
   * :param doc: The page's document.
   * :return: The running shop page.
   */
  static start(doc) {
    const page = new ShopPage(doc);
    page.start();
    return page;
  }
}

App.page = App.start(document);
Owner.start(document, (address) => window.location.replace(address));
