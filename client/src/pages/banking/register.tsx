import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import WebsiteLogo from "@/components/website-logo";
import { bankingRegister } from "@/lib/banking-api";
import { publicInfo } from "@/lib/portal-api";
import { useToast } from "@/hooks/use-toast";
import { useCustomerLocalization } from "@/lib/customer-localization";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import HumanVerification from "@/components/ui/human-verification";
import RegistrationFields from "@/components/customer/RegistrationFields";

interface Props { params: { websiteUid: string } }
const GOLD = "#D4AF37";

export default function BankingRegisterPage({ params }: Props) {
  const { websiteUid } = params;
  const { toast } = useToast();
  const { t } = useCustomerLocalization();
  const schema = useMemo(
    () =>
      z.object({
        username: z.string().min(3, t("Min 3 characters")),
        email: z.string().email(t("Valid email required")),
        password: z.string().min(6, t("Min 6 characters")),
        confirmPassword: z.string(),
        firstName: z.string().min(1, "Required"),
        lastName: z.string().min(1, "Required"),
        termsAccepted: z.boolean().refine(Boolean, t("You must agree to the Terms & Conditions")),
        accountType: z.enum(["checking", "savings"], { required_error: t("Account type is required") }),
        bankingRegion: z.enum(["USA", "EUROPE"], { required_error: t("Account region is required") }),
        phone: z.string().optional(),
        dateOfBirth: z.string().min(1, "Date of birth is required"),
        homeAddress: z.string().min(1, "Home address is required"),
        documentType: z.enum(["passport", "national_id", "drivers_license", "utility_bill", "other"], { required_error: "Identity document is required" }),
        documentNumber: z.string().min(1, "Document number is required"),
        country: z.string().min(2, "Country is required"),
        transactionPin: z.string().regex(/^\d{4,6}$/, "Transaction PIN must be 4 to 6 digits"),
        confirmTransactionPin: z.string(),
      }).refine((d) => d.password === d.confirmPassword, { message: t("Passwords don't match"), path: ["confirmPassword"] })
        .refine((d) => d.transactionPin === d.confirmTransactionPin, { message: t("Transaction PINs don't match"), path: ["confirmTransactionPin"] }),
    [t],
  );
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [humanVerified, setHumanVerified] = useState(false);
  const [step, setStep] = useState(1);
  const { data: site } = useQuery({ queryKey: ["public-info", websiteUid], queryFn: () => publicInfo(websiteUid) });

  const bankName = String(site?.name ?? "AVENQORA BANK").trim();

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", email: "", password: "", confirmPassword: "", firstName: "", lastName: "", phone: "", dateOfBirth: "", homeAddress: "", documentType: undefined, documentNumber: "", country: "", transactionPin: "", confirmTransactionPin: "", termsAccepted: false, accountType: undefined, bankingRegion: undefined },
  });

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setLoading(true);
    try {
      const { confirmPassword, ...rest } = values;
      await bankingRegister({ websiteUid, ...rest });
      setDone(true);
    } catch (err: any) {
      toast({ title: t("Registration failed"), description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };


  const stepFields: Record<number, (keyof z.infer<typeof schema>)[]> = {
    1: ["firstName", "lastName", "dateOfBirth", "homeAddress", "country"],
    2: ["documentType", "documentNumber", "accountType", "bankingRegion", "username", "email", "phone", "password", "confirmPassword", "transactionPin", "confirmTransactionPin", "termsAccepted"],
  };
  const continueStep = async () => {
    const valid = await form.trigger(stepFields[step], { shouldFocus: true });
    if (!valid) return;
    if (step === 2 && !humanVerified) {
      toast({ title: t("Verification required"), description: t("Please complete the security verification before continuing."), variant: "destructive" });
      return;
    }
    setStep(step + 1);
  };
  const values = form.getValues();
  const display = (value: unknown) => String(value ?? "").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

  if (done) return (
    <div className="min-h-[100dvh] bg-[#0a1628] flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 mx-auto" style={{ background: GOLD + "20", border: "1px solid " + GOLD + "66" }}>
          <span className="text-2xl font-bold" style={{ color: GOLD }}>✓</span>
        </div>
        <h2 className="text-xl font-bold text-white mb-2">{t("Account Created!")}</h2>
        <p className="text-slate-400 text-sm mb-6">{t("Check your email to verify your account. Your account is not active yet, so please try signing in again later.")}</p>
        <Link href={`/banking/${websiteUid}/login`} className="inline-block px-6 py-2.5 text-slate-950 rounded-lg font-medium transition-colors" style={{ background: GOLD }}>{t("Back to Login")}</Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-[#0a1628] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-2xl">
        <div className="flex flex-col items-center mb-7 text-center">
          {site?.logoUrl ? <WebsiteLogo src={site.logoUrl} alt={bankName + " logo"} size={64} className="mb-3" /> : <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3" style={{ background: GOLD + "20", border: "1px solid " + GOLD + "66" }}><span className="text-2xl font-bold" style={{ color: GOLD }}>{bankName.charAt(0)}</span></div>}
          <h1 className="text-2xl font-bold text-white">{bankName}</h1>
          <p className="text-slate-400 text-sm mt-1">{t("Open your banking account")}</p>
          <Link href={`/banking/${websiteUid}/login`} className="mt-3 text-sm font-medium hover:underline" style={{ color: GOLD }}>{t("Already have an account?")} {t("Sign in")}</Link>
        </div>
        <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-5 sm:p-8 shadow-xl">
          <div className="mb-7">
            <div className="flex items-center justify-between mb-3"><span className="text-sm font-semibold text-white">{t("Step")} {step} {t("of")} 3</span><span className="text-xs text-slate-400">{step === 1 ? t("Personal Details") : step === 2 ? t("Identity & Account Details") : t("Review & Create Account")}</span></div>
            <div className="grid grid-cols-3 gap-2">{[1,2,3].map(n => <div key={n} className="h-1.5 rounded-full" style={{ background: n <= step ? GOLD : "rgba(148,163,184,.22)" }} />)}</div>
          </div>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              {step === 1 && <section className="space-y-4">
                <h2 className="text-xl font-bold text-white">{t("Personal Details")}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField control={form.control} name="firstName" render={({field}) => <FormItem><FormLabel className="text-slate-300">{t("First Name")}</FormLabel><FormControl><Input placeholder="John" className="bg-slate-900/60 border-slate-700 text-white h-11" {...field}/></FormControl><FormMessage/></FormItem>}/>
                  <FormField control={form.control} name="lastName" render={({field}) => <FormItem><FormLabel className="text-slate-300">{t("Last Name")}</FormLabel><FormControl><Input placeholder="Doe" className="bg-slate-900/60 border-slate-700 text-white h-11" {...field}/></FormControl><FormMessage/></FormItem>}/>
                </div>
                <RegistrationFields control={form.control} config={site?.registrationConfig} paymentSite section="personal"/>
              </section>}
              {step === 2 && <section className="space-y-4">
                <h2 className="text-xl font-bold text-white">{t("Identity & Account Details")}</h2>
                <RegistrationFields control={form.control} config={{...(site?.registrationConfig ?? {}), websiteUid, requirePin:true}} paymentSite section="identity"/>
                <FormField control={form.control} name="bankingRegion" render={({field}) => <FormItem><FormLabel className="text-slate-300">{t("Account Region")}</FormLabel><FormControl><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{[{value:"USA" as const,label:"United States",currency:"US dollars · USD"},{value:"EUROPE" as const,label:"Europe",currency:"Euros · EUR"}].map(option => <button key={option.value} type="button" aria-pressed={field.value===option.value} onClick={()=>field.onChange(option.value)} className="min-h-[82px] rounded-xl border px-3 py-3 text-left transition-colors" style={field.value===option.value ? {borderColor:GOLD,background:GOLD+"18",boxShadow:"0 0 0 1px "+GOLD+"55"} : {borderColor:"rgba(148,163,184,.25)",background:"rgba(15,23,42,.5)"}}><span className="block text-sm font-semibold text-white">{option.label}</span><span className="mt-1 block text-xs text-slate-400">{option.currency}</span></button>)}</div></FormControl><FormMessage/>{field.value && <p className="text-xs text-slate-400">Your first account will use {field.value==="EUROPE"?"euros (EUR)":"US dollars (USD)"} when it is opened.</p>}</FormItem>}/>
                <div className="border-t border-slate-700/70 pt-4 space-y-4"><h3 className="font-semibold text-white">{t("Online Banking Access")}</h3>
                  <FormField control={form.control} name="username" render={({field})=><FormItem><FormLabel className="text-slate-300">{t("Username")}</FormLabel><FormControl><Input placeholder="johndoe" className="bg-slate-900/60 border-slate-700 text-white h-11" {...field}/></FormControl><FormMessage/></FormItem>}/>
                  <FormField control={form.control} name="email" render={({field})=><FormItem><FormLabel className="text-slate-300">{t("Email Address")}</FormLabel><FormControl><Input type="email" placeholder="john@example.com" className="bg-slate-900/60 border-slate-700 text-white h-11" {...field}/></FormControl><FormMessage/></FormItem>}/>
                  <FormField control={form.control} name="phone" render={({field})=><FormItem><FormLabel className="text-slate-300">Phone *</FormLabel><FormControl><Input placeholder="+1 555 0000" className="bg-slate-900/60 border-slate-700 text-white h-11" {...field}/></FormControl><FormMessage/></FormItem>}/>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField control={form.control} name="password" render={({field})=><FormItem><FormLabel className="text-slate-300">{t("Password")}</FormLabel><FormControl><div className="relative"><Input type={showPassword?"text":"password"} placeholder="••••••••" className="pr-11 bg-slate-900/60 border-slate-700 text-white h-11" {...field}/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?t("Hide password"):t("Show password")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{showPassword?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}</button></div></FormControl><FormMessage/></FormItem>}/>
                    <FormField control={form.control} name="confirmPassword" render={({field})=><FormItem><FormLabel className="text-slate-300">{t("Confirm Password")}</FormLabel><FormControl><div className="relative"><Input type={showConfirmPassword?"text":"password"} placeholder="••••••••" className="pr-11 bg-slate-900/60 border-slate-700 text-white h-11" {...field}/><button type="button" onClick={()=>setShowConfirmPassword(v=>!v)} aria-label={showConfirmPassword?t("Hide password"):t("Show password")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{showConfirmPassword?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}</button></div></FormControl><FormMessage/></FormItem>}/>
                  </div>
                  <RegistrationFields control={form.control} config={{...(site?.registrationConfig ?? {}),websiteUid,requirePin:true}} section="security"/>
                  <HumanVerification onVerified={setHumanVerified} accentColor={GOLD}/>
                </div>
              </section>}
              {step === 3 && <section className="space-y-4"><h2 className="text-xl font-bold text-white">{t("Review & Create Account")}</h2><p className="text-sm text-slate-400">{t("Review your information before submitting.")}</p><div className="rounded-xl border border-slate-700/70 divide-y divide-slate-700/70">
                
                {[
                  ["Full name",[values.firstName,values.lastName].filter(Boolean).join(" ")],["Date of birth",values.dateOfBirth],["Home address",values.homeAddress],["Country",values.country],["Identity document",display(values.documentType)],["Document number",values.documentNumber],["Account type",display(values.accountType)],["Account region",values.bankingRegion],["Username",values.username],["Email",values.email],["Phone",values.phone]
                ].map(([label,value])=><div key={label} className="flex justify-between gap-4 px-4 py-3 text-sm"><span className="text-slate-400">{label}</span><span className="text-white text-right break-all">{value || "—"}</span></div>)}
              </div><p className="text-xs text-slate-400">{t("Password and transaction PIN are hidden for security.")}</p></section>}
              <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
                {step>1 && <Button type="button" variant="outline" onClick={()=>setStep(step-1)} className="h-11 border-slate-600 text-slate-200 hover:bg-slate-700">{t("Back")}</Button>}
                {step<3 ? <Button type="button" onClick={continueStep} className="h-11 flex-1 text-slate-950 font-semibold hover:opacity-90" style={{background:GOLD}}>{t("Continue")} →</Button> : <Button type="submit" disabled={loading} className="h-11 flex-1 text-slate-950 font-semibold hover:opacity-90" style={{background:GOLD}}>{loading?t("Creating Account..."):t("Create Account")}</Button>}
              </div>
            </form>
          </Form>
          <p className="mt-5 text-center text-sm text-slate-500">{t("Already have an account?")}{" "}<Link href={`/banking/${websiteUid}/login`} className="font-medium hover:underline" style={{color:GOLD}}>{t("Sign in")}</Link></p>
        </div>
      </div>
    </div>
  );

}
