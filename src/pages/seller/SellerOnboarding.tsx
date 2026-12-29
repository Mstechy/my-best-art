import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock3, FileCheck2, Loader2, Send, XCircle } from "lucide-react";
import MarketplaceNavbar from "@/components/MarketplaceNavbar";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Container } from "@/components/ui/Container";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useSEO } from "@/hooks/useSEO";
import { supabase } from "@/integrations/supabase/client";
import { getUserFacingErrorMessage, logError } from "@/lib/errorHandler";
import { toast } from "sonner";

type ApplicationStatus = "submitted" | "under_review" | "more_info_required" | "approved" | "rejected" | "suspended";
type SellerApplication = { id: string; business_name: string; business_description: string; phone: string; location: string; category_ids: string[]; logo_url: string | null; status: ApplicationStatus; review_note: string | null; created_at: string; updated_at: string };
type Category = { id: string; name: string; slug: string; sort_order: number };

const statusCopy: Record<ApplicationStatus, { label: string; description: string; icon: typeof Clock3 }> = {
  submitted: { label: "Submitted", description: "Your application has been received and is waiting for admin review.", icon: Send },
  under_review: { label: "Under review", description: "An admin is reviewing your business information.", icon: Clock3 },
  more_info_required: { label: "More information required", description: "Please update the requested information and submit the application again.", icon: FileCheck2 },
  approved: { label: "Approved", description: "Seller access is enabled. Continue to your Seller Centre to finish your store setup.", icon: CheckCircle2 },
  rejected: { label: "Needs changes", description: "Your application was not approved. Review the admin note, make corrections and resubmit.", icon: XCircle },
  suspended: { label: "Suspended", description: "Seller access is currently suspended. Contact Tradibu support if you need help.", icon: XCircle },
};

export default function SellerOnboarding() {
  const { user } = useAuth();
  const [application, setApplication] = useState<SellerApplication | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ businessName: "", description: "", phone: "", location: "", logoUrl: "", categoryIds: [] as string[] });

  useSEO({ title: "Seller application", description: "Apply to sell on Tradibu and track your seller application status.", url: "/seller/onboarding" });

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [applicationResult, categoryResult] = await Promise.all([
        supabase.from("seller_applications" as any).select("*").eq("applicant_id", user.id).maybeSingle(),
        supabase.from("categories" as any).select("id,name,slug,sort_order").order("sort_order", { ascending: true }),
      ]);
      if (applicationResult.error) throw applicationResult.error;
      if (categoryResult.error) throw categoryResult.error;
      const nextApplication = applicationResult.data as unknown as SellerApplication | null;
      setApplication(nextApplication);
      setCategories((categoryResult.data ?? []) as unknown as Category[]);
      if (nextApplication) {
        setForm({ businessName: nextApplication.business_name, description: nextApplication.business_description, phone: nextApplication.phone, location: nextApplication.location, logoUrl: nextApplication.logo_url ?? "", categoryIds: nextApplication.category_ids ?? [] });
      }
    } catch (error) {
      logError(error, "load_seller_application");
      toast.error(getUserFacingErrorMessage(error, "load"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [user]);

  const canEdit = !application || application.status === "rejected" || application.status === "more_info_required";
  const selectedCategoryNames = useMemo(() => categories.filter(category => form.categoryIds.includes(category.id)).map(category => category.name), [categories, form.categoryIds]);

  const toggleCategory = (id: string) => setForm(current => ({ ...current, categoryIds: current.categoryIds.includes(id) ? current.categoryIds.filter(value => value !== id) : [...current.categoryIds, id] }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.businessName.trim() || form.description.trim().length < 20 || form.phone.trim().length < 7 || !form.location.trim()) {
      toast.error("Complete the required business information before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.rpc("submit_seller_application" as any, {
        _business_name: form.businessName.trim(),
        _business_description: form.description.trim(),
        _phone: form.phone.trim(),
        _location: form.location.trim(),
        _category_ids: form.categoryIds,
        _logo_url: form.logoUrl.trim() || null,
      } as any);
      if (error) throw error;
      toast.success("Seller application submitted");
      await load();
    } catch (error) {
      logError(error, "submit_seller_application");
      toast.error(getUserFacingErrorMessage(error, "save"));
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="min-h-screen bg-background text-foreground"><MarketplaceNavbar showPublicSecondaryNav /><main id="main-content"><Container className="py-10 md:py-16">
    <Link to="/sell-on-tradibu" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Seller information</Link>
    <div className="mt-8 max-w-3xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Seller Centre</p><h1 className="mt-3 font-display text-3xl font-bold tracking-tight md:text-4xl">Seller application</h1><p className="mt-3 text-muted-foreground">Tell Tradibu about your business. These details are reviewed before seller listing tools are enabled.</p></div>
    {loading ? <div className="flex items-center gap-3 py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Loading your application…</div> : application ? <ApplicationStatusCard application={application} /> : null}
    {(!application || canEdit) && !loading ? <Card className="mt-8 max-w-3xl"><CardHeader><CardTitle>{application ? "Update your application" : "Start your application"}</CardTitle><CardDescription>Use accurate information that buyers can understand and Tradibu can verify.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="space-y-6">
      <div className="grid gap-5 md:grid-cols-2"><Field label="Business or store name" required><Input value={form.businessName} onChange={e => setForm({ ...form, businessName: e.target.value })} maxLength={120} required placeholder="Example: Adebayo Electronics" /></Field><Field label="Business phone number" required><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} maxLength={40} required placeholder="+234 …" /></Field></div>
      <Field label="Business location" required><Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} maxLength={160} required placeholder="City, state, Nigeria" /></Field>
      <Field label="Business description" required hint={`${form.description.length}/1000 · at least 20 characters`}><Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} maxLength={1000} minLength={20} required placeholder="What do you sell, and what should buyers know about your business?" /></Field>
      <div className="rounded-xl border border-border bg-muted/20 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Store logo</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">You do not need to find or paste an image link here. Upload your logo from Store Profile after seller approval.</p>
          </div>
          {form.logoUrl && <img src={form.logoUrl} alt="Current store logo" loading="lazy" decoding="async" className="h-14 w-14 rounded-full object-cover" />}
        </div>
      </div>
      <div><p className="text-sm font-medium">Product categories <span className="text-muted-foreground">(optional, choose all that apply)</span></p><div className="mt-3 grid gap-2 sm:grid-cols-2">{categories.map(category => <label key={category.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-sm transition-colors ${form.categoryIds.includes(category.id) ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}><input type="checkbox" checked={form.categoryIds.includes(category.id)} onChange={() => toggleCategory(category.id)} className="h-4 w-4 accent-primary" />{category.name}</label>)}</div>{selectedCategoryNames.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Selected: {selectedCategoryNames.join(", ")}</p>}</div>
      <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-muted-foreground">By submitting, you agree to follow the <Link className="underline" to="/seller-agreement">Seller Agreement</Link> and keep listing information accurate.</p><Button type="submit" disabled={submitting} className="gap-2">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{submitting ? "Submitting…" : application ? "Resubmit application" : "Submit application"}</Button></div>
    </form></CardContent></Card> : null}
    {application?.status === "approved" && <div className="mt-8 flex flex-wrap gap-3"><Button asChild><Link to="/seller/dashboard">Open Seller Centre</Link></Button><Button asChild variant="outline"><Link to="/seller/store">Complete store profile</Link></Button></div>}
  </Container></main><SiteFooter /></div>;
}

function ApplicationStatusCard({ application }: { application: SellerApplication }) {
  const copy = statusCopy[application.status];
  const Icon = copy.icon;
  return <Card className="mt-8 max-w-3xl border-primary/20"><CardContent className="flex gap-4 p-6"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{copy.label}</h2><span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{application.status.replace(/_/g, " ")}</span></div><p className="mt-1 text-sm text-muted-foreground">{copy.description}</p>{application.review_note && <div className="mt-4 rounded-xl bg-muted/70 p-3 text-sm"><span className="font-medium">Admin note: </span>{application.review_note}</div>}</div></CardContent></Card>;
}

function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) { return <div className="space-y-2"><div className="flex items-baseline justify-between gap-3"><label className="text-sm font-medium">{label}{required && <span className="ml-1 text-destructive">*</span>}</label>{hint && <span className="text-xs text-muted-foreground">{hint}</span>}</div>{children}</div>; }
