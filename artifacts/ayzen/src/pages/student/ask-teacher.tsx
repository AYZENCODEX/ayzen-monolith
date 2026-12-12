/**
 * Ask teacher: a question goes to the coaching office's own support queue, so it
 * is answered where the office already answers everything else. The list below
 * is only ever my own questions (the API scopes them to my account).
 */
import { useMemo, useState } from "react";
import { MessageCircleQuestion, Send } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { Card, Empty, Loading, ErrorNote, Pill } from "@/components/coaching/okas/ui";
import { useQuestions, useAskQuestion, useFaculty, prettyDay, StudentApiError } from "@/lib/student-app-api";

const STATUS_LABEL = { open: "Waiting for reply", pending: "In review", closed: "Answered" } as const;
const STATUS_TONE = { open: "info", pending: "warn", closed: "good" } as const;

export default function StudentAskTeacherPage() {
  const questions = useQuestions();
  const faculty = useFaculty();
  const ask = useAskQuestion();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [batchId, setBatchId] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);

  const batches = useMemo(() => {
    const seen = new Map<number, string>();
    for (const member of faculty.data?.faculty ?? []) {
      for (const batch of member.batches) seen.set(batch.batchId, `${batch.name} · ${batch.subject}`);
    }
    return [...seen.entries()];
  }, [faculty.data]);

  const rows = questions.data?.questions ?? [];

  function submit() {
    setFormError(null);
    if (subject.trim().length < 3) {
      setFormError("Give the question a short subject (at least 3 characters).");
      return;
    }
    if (body.trim().length < 5) {
      setFormError("Write your question (at least 5 characters).");
      return;
    }
    ask.mutate(
      { subject: subject.trim(), body: body.trim(), batchId: batchId === "" ? null : Number(batchId) },
      {
        onSuccess: () => {
          setSubject("");
          setBody("");
          setBatchId("");
        },
        onError: (error) => {
          setFormError(error instanceof StudentApiError ? error.message : "Could not send your question.");
        },
      },
    );
  }

  return (
    <>
      <StudentPageHead
        eyebrow="Academics"
        title="Ask teacher"
        sub="Your question goes to your coaching office"
        back="/student/more"
      />

      <Card title="New question" sub="Be specific: subject, what you tried, where you got stuck">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="student-label">Subject</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={120}
              placeholder="e.g. Physics - refraction problem 4"
              style={{ padding: "9px 10px", borderRadius: 10, border: "1px solid var(--ok-line-2)", background: "var(--ok-surface)", color: "var(--ok-text)", fontSize: 13 }}
            />
          </label>

          {batches.length > 0 && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="student-label">Batch (optional)</span>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                style={{ padding: "9px 10px", borderRadius: 10, border: "1px solid var(--ok-line-2)", background: "var(--ok-surface)", color: "var(--ok-text)", fontSize: 13 }}
              >
                <option value="">Not batch specific</option>
                {batches.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="student-label">Your question</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
              maxLength={2000}
              placeholder="Explain what you need help with"
              style={{ padding: "9px 10px", borderRadius: 10, border: "1px solid var(--ok-line-2)", background: "var(--ok-surface)", color: "var(--ok-text)", fontSize: 13, resize: "vertical", fontFamily: "inherit" }}
            />
          </label>

          {formError && <div style={{ fontSize: 12, color: "var(--ok-danger)" }}>{formError}</div>}

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="student-btn-light"
              onClick={submit}
              disabled={ask.isPending}
              style={{ background: "var(--ok-accent)", color: "#fff", display: "inline-flex", alignItems: "center", gap: 6, opacity: ask.isPending ? 0.7 : 1 }}
            >
              <Send size={14} /> {ask.isPending ? "Sending..." : "Send question"}
            </button>
            <span style={{ fontSize: 11.5, color: "var(--ok-muted)" }}>{body.trim().length}/2000</span>
          </div>
        </div>
      </Card>

      {questions.isLoading && <Loading rows={3} />}
      {questions.error && <ErrorNote error={questions.error} onRetry={() => void questions.refetch()} />}

      {!questions.isLoading && !questions.error && (
        <Card title="Your questions" sub="Only you and your coaching office can see these" flush>
          {rows.length === 0 ? (
            <Empty title="No questions yet">
              Ask about a topic, a problem or a class you missed - the office replies here.
            </Empty>
          ) : (
            <div className="student-list">
              {rows.map((q) => (
                <div key={q.id} className="student-row" style={{ alignItems: "flex-start" }}>
                  <div className="student-row-time">{prettyDay(q.askedAt)}</div>
                  <div className="student-row-main">
                    <div className="student-row-title">{q.subject}</div>
                    <div className="student-row-sub" style={{ whiteSpace: "pre-wrap" }}>
                      {q.body}
                    </div>
                    {q.answer && (
                      <div style={{ marginTop: 6, padding: "8px 10px", borderRadius: 10, background: "var(--ok-surface-2, rgba(0,0,0,0.03))", fontSize: 12.5 }}>
                        <b style={{ fontSize: 11, color: "var(--ok-muted)", display: "block", marginBottom: 2 }}>Reply</b>
                        <span style={{ whiteSpace: "pre-wrap" }}>{q.answer}</span>
                      </div>
                    )}
                  </div>
                  <div className="student-row-right">
                    <Pill tone={STATUS_TONE[q.status]} dot>
                      {STATUS_LABEL[q.status]}
                    </Pill>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--ok-muted)", padding: "2px 2px 8px" }}>
        <MessageCircleQuestion size={12} />
        Replies arrive in this list and in your inbox.
      </div>
    </>
  );
}
