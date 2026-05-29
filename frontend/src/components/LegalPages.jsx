const legalUpdatedAt = "May 7, 2026";

const sections = {
  privacy: {
    eyebrow: "Privacy Policy",
    title: "Valen Apps Privacy Policy",
    intro:
      "This Privacy Policy explains how Valen Apps collects, uses, and protects information when plumbing servicees use our operations platform.",
    blocks: [
      {
        heading: "Information We Collect",
        body: [
          "Account information, including names, email addresses, company names, roles, and login credentials.",
          "Business records entered into the platform, including customers, jobs, technician profiles, estimates, invoices, service notes, and related communications.",
          "Integration data needed to connect supported third-party services, including QuickBooks customer, invoice, payment, and sync status information when a company enables that integration.",
          "Technical information such as device, browser, IP address, log events, usage activity, and security events.",
        ],
      },
      {
        heading: "How We Use Information",
        body: [
          "To provide, secure, maintain, and improve the Valen Apps platform.",
          "To authenticate users, manage company workspaces, support role-based access, and process requested actions.",
          "To sync enabled integrations, generate operational records, send configured emails, troubleshoot issues, and support customers.",
          "To monitor reliability, prevent abuse, comply with legal obligations, and protect the rights and safety of Valen Apps, our customers, and others.",
        ],
      },
      {
        heading: "QuickBooks Data",
        body: [
          "When a company connects QuickBooks, Valen Apps accesses only the QuickBooks data needed to provide the requested sync and import features.",
          "QuickBooks access and refresh tokens are encrypted before storage. QuickBooks data is not sold, rented, or used for unrelated advertising.",
          "A company admin may disconnect QuickBooks from inside the platform or revoke access through Intuit.",
        ],
      },
      {
        heading: "Sharing And Service Providers",
        body: [
          "We do not sell personal information. We may share information with hosting, database, email, logging, analytics, security, and integration providers that help us operate the service.",
          "We may disclose information if required by law, to enforce our agreements, or to protect the platform and its users.",
        ],
      },
      {
        heading: "Security And Retention",
        body: [
          "We use administrative, technical, and organizational safeguards designed to protect information, including encryption for sensitive integration and SMTP secrets.",
          "We retain information for as long as needed to provide the service, comply with legal obligations, resolve disputes, enforce agreements, and maintain business records.",
        ],
      },
      {
        heading: "Your Choices",
        body: [
          "Company admins can update many account, company, customer, job, invoice, integration, and user records inside the platform.",
          "To request access, correction, export, deletion, or other privacy assistance, contact us at support@valenapps.com.",
        ],
      },
      {
        heading: "Changes",
        body: [
          "We may update this Privacy Policy from time to time. The updated version will be posted on this page with a new effective date.",
        ],
      },
    ],
  },
  eula: {
    eyebrow: "End User License Agreement",
    title: "Valen Apps End User License Agreement",
    intro:
      "This End User License Agreement governs access to and use of Valen Apps by customers, administrators, and authorized users.",
    blocks: [
      {
        heading: "License And Access",
        body: [
          "Subject to this agreement, Valen Apps grants each authorized user a limited, non-exclusive, non-transferable, revocable right to access and use the platform for internal business operations.",
          "Users must provide accurate account information, keep credentials secure, and use the service only on behalf of the company workspace they are authorized to access.",
        ],
      },
      {
        heading: "Acceptable Use",
        body: [
          "Users may not misuse the platform, attempt unauthorized access, interfere with service operation, reverse engineer the software, bypass usage limits, or use the service for unlawful activity.",
          "Users are responsible for the accuracy, legality, and appropriateness of data entered into the platform.",
        ],
      },
      {
        heading: "Customer Data",
        body: [
          "Customers retain ownership of business data they submit to Valen Apps.",
          "Valen Apps may process customer data to provide the service, support requested features, maintain security, perform integrations, and comply with applicable obligations.",
        ],
      },
      {
        heading: "Third-Party Services",
        body: [
          "The platform may connect with third-party services such as QuickBooks and email providers when enabled by a company admin.",
          "Third-party services are governed by their own terms and privacy policies. Valen Apps is not responsible for third-party service availability, behavior, or changes.",
        ],
      },
      {
        heading: "Intellectual Property",
        body: [
          "Valen Apps and its software, design, workflows, documentation, logos, and related materials are owned by Valen Apps or its licensors.",
          "No rights are granted except for the limited use rights expressly described in this agreement.",
        ],
      },
      {
        heading: "Disclaimers And Liability",
        body: [
          "The service is provided as available. To the maximum extent permitted by law, Valen Apps disclaims warranties of merchantability, fitness for a particular purpose, and non-infringement.",
          "Valen Apps is not liable for indirect, incidental, special, consequential, punitive, or lost-profit damages arising from use of the service.",
        ],
      },
      {
        heading: "Suspension And Termination",
        body: [
          "Valen Apps may suspend or terminate access if a user violates this agreement, creates security risk, fails to pay applicable fees, or uses the service in a way that may harm Valen Apps, other users, or third parties.",
        ],
      },
      {
        heading: "Contact",
        body: [
          "Questions about this agreement may be sent to support@valenapps.com.",
        ],
      },
    ],
  },
};

export function LegalPage({ type }) {
  const content = sections[type] || sections.privacy;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto max-w-4xl px-6 py-10 sm:py-14">
        <a href="/login" className="text-sm font-semibold text-blue-700 hover:text-blue-900">
          Valen Apps
        </a>

        <div className="mt-8 border-b border-slate-200 pb-8">
          <div className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
            {content.eyebrow}
          </div>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            {content.title}
          </h1>
          <p className="mt-4 text-sm font-semibold text-slate-500">
            Effective date: {legalUpdatedAt}
          </p>
          <p className="mt-6 max-w-3xl text-base leading-7 text-slate-700">
            {content.intro}
          </p>
        </div>

        <div className="space-y-9 py-8">
          {content.blocks.map((block) => (
            <section key={block.heading}>
              <h2 className="text-xl font-bold text-slate-950">{block.heading}</h2>
              <div className="mt-3 space-y-3 text-base leading-7 text-slate-700">
                {block.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="border-t border-slate-200 pt-6 text-sm text-slate-500">
          <div className="flex flex-wrap gap-4">
            <a href="/privacy" className="font-semibold text-slate-700 hover:text-slate-950">
              Privacy Policy
            </a>
            <a href="/eula" className="font-semibold text-slate-700 hover:text-slate-950">
              EULA
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
