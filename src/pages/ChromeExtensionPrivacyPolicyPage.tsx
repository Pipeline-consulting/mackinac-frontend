const ChromeExtensionPrivacyPolicyPage = () => {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <div className="mb-8 flex justify-center">
          <img
            src="/lovable-uploads/logo.svg"
            alt="Mackinac Center Logo"
            className="h-auto w-48"
          />
        </div>

        <h1 className="text-3xl font-bold tracking-tight">
          Privacy Policy — Mackinac Notes Chrome Extension
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: June 2026</p>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Overview</h2>
          <p className="leading-7">
            Mackinac Notes is a Chrome browser extension developed by Pipeline.app on
            behalf of Mackinac Center for Public Policy. This policy explains what data
            the extension accesses, how it is used, and how it is stored.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Data collected</h2>
          <p className="leading-7">
            The extension accesses the following data only when you take an explicit
            action:
          </p>
          <ul className="list-disc space-y-2 pl-6 leading-7">
            <li>Current tab URL and page title (to save the page to your project)</li>
            <li>Selected text (when you choose Save highlight)</li>
            <li>Visible screenshot (when you choose Take screenshot)</li>
            <li>Email and password (used once to authenticate)</li>
          </ul>
          <p className="leading-7">
            The extension does not collect browsing history, read page content
            passively, track activity across sites, or share data with advertisers.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Data storage</h2>
          <p className="leading-7">
            All data is stored in your Mackinac Center account hosted on Supabase. Your
            login session token is stored in Chrome&apos;s local extension storage and
            is not transmitted to any third party.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Data sharing</h2>
          <p className="leading-7">
            Saved pages, highlights, and screenshots are stored exclusively in your
            Mackinac Center project. Pipeline.app employees do not access your data
            except for technical support at your request. No data is sold or shared with
            advertisers.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Data deletion</h2>
          <p className="leading-7">
            You may delete any saved item from within Mackinac Center at any time. To
            request full account deletion contact{" "}
            <a
              href="mailto:support@pipeline.app"
              className="text-primary underline underline-offset-4 hover:text-primary/80"
            >
              support@pipeline.app
            </a>
            .
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Changes to this policy</h2>
          <p className="leading-7">
            If this policy changes materially we will update the Last updated date and
            notify active users by email.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Contact</h2>
          <p className="leading-7">
            Pipeline.app ·{" "}
            <a
              href="mailto:brian@pipeline.app"
              className="text-primary underline underline-offset-4 hover:text-primary/80"
            >
              brian@pipeline.app
            </a>{" "}
            ·{" "}
            <a
              href="tel:+12566065885"
              className="text-primary underline underline-offset-4 hover:text-primary/80"
            >
              (256) 606-5885
            </a>{" "}
            ·{" "}
            <a
              href="https://research.mackinac.org"
              className="text-primary underline underline-offset-4 hover:text-primary/80"
              target="_blank"
              rel="noopener noreferrer"
            >
              research.mackinac.org
            </a>
          </p>
        </section>
      </div>
    </main>
  );
};

export default ChromeExtensionPrivacyPolicyPage;
