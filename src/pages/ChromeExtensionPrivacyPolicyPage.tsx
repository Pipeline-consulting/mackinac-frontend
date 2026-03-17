const ChromeExtensionPrivacyPolicyPage = () => {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Mackinac Center Chrome Extension
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Effective date: March 17, 2026
        </p>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Overview</h2>
          <p className="leading-7">
            This extension allows Mackinac Center researchers to save web page
            links to their projects directly from the browser. Users can quickly
            bookmark and organize URLs they find while researching, associating
            each saved link with a specific project for easy retrieval later.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Information We Collect</h2>
          <p className="leading-7">
            The extension stores the links that a signed-in user chooses to save
            and the selected project association for each saved link.
          </p>
          <p className="leading-7">
            The extension does not sell personal information and does not collect
            browsing history beyond the pages a user explicitly chooses to save.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">How We Use Information</h2>
          <p className="leading-7">
            Saved links are used only to help users organize research sources
            within Mackinac Center projects and make those sources available for
            later review.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Data Sharing</h2>
          <p className="leading-7">
            We do not sell or rent saved link data. Information is shared only as
            needed to operate and secure the Mackinac Center platform.
          </p>
        </section>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold">Contact</h2>
          <p className="leading-7">
            If you have questions about this privacy policy, contact Mackinac
            Center through your organization&apos;s standard support channel.
          </p>
        </section>
      </div>
    </main>
  );
};

export default ChromeExtensionPrivacyPolicyPage;
