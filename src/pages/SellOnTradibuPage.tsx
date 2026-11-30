import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  PackagePlus,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import MarketplaceNavbar from "@/components/MarketplaceNavbar";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";
import { useSEO } from "@/hooks/useSEO";

const benefits = [
  { icon: Store, title: "Build a trusted storefront", body: "Present your business, policies and catalogue in one consistent Tradibu store." },
  { icon: PackagePlus, title: "Manage your catalogue", body: "Create and maintain listings, stock, images and category information from one workspace." },
  { icon: LayoutDashboard, title: "Run your day-to-day work", body: "Review orders, product approvals and store tasks without building a separate website." },
  { icon: Truck, title: "Set clear fulfilment terms", body: "Tell buyers where you deliver and what shipping and returns information applies." },
];

const steps = [
  "Create a Tradibu account or sign in.",
  "Submit your business information and product categories.",
  "Tradibu reviews the application and may request more information.",
  "After approval, complete your store and start submitting listings.",
];

const faqs = [
  ["Who can apply?", "Businesses and independent merchants who can provide accurate product, fulfilment and contact information can apply."],
  ["Is approval automatic?", "No. Seller access is reviewed by Tradibu. Creating an account does not grant permission to list products."],
  ["How do I upload products?", "Approved sellers use the Seller Centre to add listings, manage images and stock, or use the existing bulk import workflow."],
  ["How are payments handled?", "Buyer payments use Tradibu's configured Paystack checkout. Seller settlement and marketplace terms follow the configured platform policies."],
];

export default function SellOnTradibuPage() {
  useSEO({
    title: "Sell on Tradibu",
    description: "Apply to sell products on Tradibu and manage your catalogue, orders and storefront from one marketplace workspace.",
    url: "/sell-on-tradibu",
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <MarketplaceNavbar showPublicSecondaryNav />
      <main id="main-content">
        <section className="border-b border-border/60 bg-gradient-to-br from-primary/10 via-background to-muted/40">
          <Container className="grid gap-10 py-16 md:grid-cols-[1.15fr_.85fr] md:items-center md:py-24">
            <div className="max-w-2xl">
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-primary">Tradibu Seller Centre</p>
              <h1 className="font-display text-4xl font-bold tracking-tight md:text-6xl">Grow your business. Reach more customers.</h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground md:text-lg">
                Bring your products online, manage your store and fulfil orders through one connected marketplace built for independent sellers.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="gap-2">
                  <Link to="/auth/register?role=seller&redirect=%2Fseller%2Fonboarding">Become a seller <ArrowRight className="h-4 w-4" /></Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href="#how-it-works">How it works</a>
                </Button>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Seller access is reviewed before product listing is enabled.</p>
            </div>
            <div className="rounded-3xl border border-border bg-card p-6 shadow-sm md:p-8">
              <div className="flex items-center gap-3 border-b border-border pb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ShieldCheck className="h-5 w-5" /></div>
                <div><p className="font-semibold">One marketplace workspace</p><p className="text-sm text-muted-foreground">Designed around real catalogue and order data.</p></div>
              </div>
              <ul className="space-y-4 pt-6 text-sm text-muted-foreground">
                {["Store profile and marketplace policies", "Product approval and inventory tools", "Orders, fulfilment and buyer communication", "Paystack checkout and configured seller terms"].map((item) => (
                  <li key={item} className="flex gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{item}</span></li>
                ))}
              </ul>
            </div>
          </Container>
        </section>

        <section className="py-16 md:py-20">
          <Container>
            <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Seller tools</p><h2 className="mt-3 font-display text-3xl font-bold tracking-tight">Everything you need to operate your shop</h2><p className="mt-3 text-muted-foreground">Tradibu gives every approved seller a consistent storefront and business workspace. It does not promise guaranteed sales.</p></div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {benefits.map(({ icon: Icon, title, body }) => <article key={title} className="rounded-2xl border border-border/70 bg-card p-5"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></div><h3 className="mt-5 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p></article>)}
            </div>
          </Container>
        </section>

        <section id="how-it-works" className="border-y border-border/60 bg-muted/30 py-16 md:py-20">
          <Container className="grid gap-10 md:grid-cols-[.8fr_1.2fr]">
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">How it works</p><h2 className="mt-3 font-display text-3xl font-bold tracking-tight">A clear path from application to first listing</h2><p className="mt-4 text-sm leading-6 text-muted-foreground">The application status remains visible to you. Tradibu only enables seller tools after the admin review is complete.</p></div>
            <ol className="grid gap-4 sm:grid-cols-2">
              {steps.map((step, index) => <li key={step} className="flex gap-4 rounded-2xl border border-border bg-card p-5"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{index + 1}</span><span className="pt-1 text-sm leading-6">{step}</span></li>)}
            </ol>
          </Container>
        </section>

        <section className="py-16 md:py-20">
          <Container className="grid gap-10 md:grid-cols-2">
            <div className="rounded-3xl border border-border bg-card p-7"><h2 className="font-display text-2xl font-bold">Seller responsibilities</h2><ul className="mt-6 space-y-4 text-sm text-muted-foreground">{["Use accurate titles, descriptions, prices and stock", "Upload genuine product images and disclose condition", "Process accepted orders within the configured fulfilment terms", "Keep delivery, return and warranty information current", "Respond to buyers and cooperate with returns or disputes"].map(item => <li key={item} className="flex gap-3"><ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{item}</span></li>)}</ul></div>
            <div><h2 className="font-display text-2xl font-bold">Common questions</h2><div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card px-5">{faqs.map(([question, answer]) => <details key={question} className="group py-4"><summary className="cursor-pointer list-none pr-6 text-sm font-semibold marker:hidden">{question}</summary><p className="mt-2 text-sm leading-6 text-muted-foreground">{answer}</p></details>)}</div></div>
          </Container>
        </section>

        <section className="pb-16 md:pb-20"><Container><div className="rounded-3xl bg-foreground px-6 py-10 text-background md:flex md:items-center md:justify-between md:px-10"><div><h2 className="font-display text-2xl font-bold">Ready to apply?</h2><p className="mt-2 max-w-xl text-sm text-background/70">Start with your real business information. You can return to the application while Tradibu reviews your details.</p></div><Button asChild size="lg" className="mt-6 gap-2 bg-primary text-primary-foreground hover:bg-primary/90 md:mt-0"><Link to="/auth/register?role=seller&redirect=%2Fseller%2Fonboarding">Start seller application <ArrowRight className="h-4 w-4" /></Link></Button></div></Container></section>
      </main>
      <SiteFooter />
    </div>
  );
}
