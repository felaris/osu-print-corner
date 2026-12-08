/**
 * A demo owner sign-in. It is not real security: the page's code and the details below
 * are public, and the figures it protects are invented. It only keeps the shop-owner
 * view off the customer pages, the way a real login would, so the flow can be shown.
 */
export class Owner {
  /** The demo details, also shown on the sign-in page. */
  static USERNAME = "owner";
  static PASSWORD = "osu-demo-2026";
  static KEY = "opc-owner-signed-in";

  /**
   * Check the details and, when they match, remember the sign-in for this tab.
   *
   * :param username: What was typed as the username.
   * :param password: What was typed as the password.
   * :return: True when signed in.
   */
  static signIn(username, password) {
    const ok = String(username).trim().toLowerCase() === Owner.USERNAME && password === Owner.PASSWORD;
    if (ok) {
      try {
        globalThis.sessionStorage.setItem(Owner.KEY, "yes");
      } catch (error) {
        return false;
      }
    }
    return ok;
  }

  /** Forget the sign-in. */
  static signOut() {
    try {
      globalThis.sessionStorage.removeItem(Owner.KEY);
    } catch (error) {
      // Nothing was stored.
    }
  }

  /**
   * Tell whether this tab is signed in as the owner.
   *
   * :return: True when signed in.
   */
  static isSignedIn() {
    try {
      return globalThis.sessionStorage.getItem(Owner.KEY) === "yes";
    } catch (error) {
      return false;
    }
  }

  /**
   * Wire the page's owner parts: send visitors without a sign-in away from owner-only
   * pages, handle the sign-in form and the sign-out button, and point the nav's owner
   * link at the dashboard once signed in.
   *
   * :param doc: The page's document.
   * :param go: Called with an address to open, so a test can watch it.
   */
  static start(doc, go) {
    const body = doc.body;
    if (body && body.dataset && body.dataset.ownerOnly !== undefined && !Owner.isSignedIn()) {
      go("login.html");
      return;
    }
    const link = doc.querySelector("#owner-link");
    if (link && Owner.isSignedIn()) {
      link.href = "dashboard.html";
      link.textContent = "Dashboard";
    }
    const form = doc.querySelector("#login-form");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const ok = Owner.signIn(doc.querySelector("#login-user").value, doc.querySelector("#login-password").value);
        doc.querySelector("#login-error").textContent = ok ? "" : "Those details do not match. Use the demo details shown on this page.";
        if (ok) {
          go("dashboard.html");
        }
      });
    }
    const out = doc.querySelector("#sign-out");
    if (out) {
      out.addEventListener("click", () => {
        Owner.signOut();
        go("index.html");
      });
    }
  }
}
