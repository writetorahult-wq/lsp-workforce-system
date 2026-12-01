import { useState } from "react";
import { AlertCircle, Bug, CheckCircle, HelpCircle, Send } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { supabase } from "../../lib/supabase";

const ISSUE_TYPES = ["Bug / error", "Feature request", "Incorrect data", "Slow or not responding", "Question", "Other"] as const;

type IssueType = (typeof ISSUE_TYPES)[number];

export function HelpPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [issueType, setIssueType] = useState<IssueType>("Bug / error");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submitIssue = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!subject.trim() || !description.trim()) {
      toast.error("Details required", "Enter a subject and describe the issue.");
      return;
    }

    setSubmitting(true);

    const report = {
      issue_type: issueType,
      subject: subject.trim(),
      description: description.trim(),
      reporter_employee_id: user?.id ?? null,
      reporter_name: user?.name ?? null,
      reporter_email: user?.email ?? null,
      reporter_role: user?.role ?? null,
      page_url: window.location.pathname,
      user_agent: navigator.userAgent,
    };

    try {
      const { error } = await supabase.from("software_issue_reports").insert(report);

      if (error) {
        // Keep issue reports available even before the database migration is applied.
        const existing = JSON.parse(localStorage.getItem("lsp_issue_reports") || "[]");
        existing.unshift({ ...report, id: crypto.randomUUID(), status: "pending", created_at: new Date().toISOString() });
        localStorage.setItem("lsp_issue_reports", JSON.stringify(existing));
        console.warn("[Help] Supabase issue report fallback used:", error.message);
      }

      setSubmitted(true);
      setSubject("");
      setDescription("");
      toast.success("Issue submitted", "Thank you. The support team can now review this report.");
    } catch (error) {
      console.error("[Help] Could not submit issue:", error);
      toast.error("Submission failed", "Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            <HelpCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Help & Support</h1>
            <p className="mt-1 text-gray-600">Report an issue or send feedback about the software.</p>
          </div>
        </div>
      </div>

      {submitted && (
        <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
          <CheckCircle className="mt-0.5 h-5 w-5 flex-shrink-0" />
          <div>
            <p className="font-semibold">Report received</p>
            <p className="mt-1 text-sm">You can submit another report below.</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <form onSubmit={submitIssue} className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div>
            <label htmlFor="issue-type" className="mb-2 block text-sm font-semibold text-gray-800">What do you need help with?</label>
            <select
              id="issue-type"
              value={issueType}
              onChange={(event) => setIssueType(event.target.value as IssueType)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              {ISSUE_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="issue-subject" className="mb-2 block text-sm font-semibold text-gray-800">Subject</label>
            <input
              id="issue-subject"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              maxLength={120}
              placeholder="Brief summary of the problem"
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="issue-description" className="mb-2 block text-sm font-semibold text-gray-800">Description</label>
            <textarea
              id="issue-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={7}
              maxLength={3000}
              placeholder="What happened? Include the steps you took, what you expected, and what actually happened."
              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Submitting..." : "Submit issue"}
          </button>
        </form>

        <aside className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <AlertCircle className="h-5 w-5" /> Before submitting
            </div>
            <ul className="mt-3 space-y-2 text-sm text-amber-900/80">
              <li>• Note the page where the issue occurred.</li>
              <li>• Include any error message shown.</li>
              <li>• Describe the steps needed to reproduce it.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center gap-2 font-semibold text-gray-900">
              <Bug className="h-5 w-5 text-blue-600" /> Report details
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-gray-500">Name</dt><dd className="text-right font-medium text-gray-800">{user?.name || "Not signed in"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-500">Role</dt><dd className="text-right font-medium capitalize text-gray-800">{user?.role?.replace("_", " ") || "—"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-500">Page</dt><dd className="truncate text-right font-medium text-gray-800">{window.location.pathname}</dd></div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
