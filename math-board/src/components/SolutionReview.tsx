import { useRef } from "react";
import { BlockMath } from "react-katex";
import type {
  CheckSolutionResponse,
  CommentLanguage,
} from "../types/solutionChecker";
import { translate, type UiLanguage } from "../i18n";
import "katex/dist/katex.min.css";

type SolutionReviewProps = {
  response: CheckSolutionResponse;
  uiLanguage: UiLanguage;
  commentLanguage: CommentLanguage;
  isSubmitting: boolean;
  onFeedbackLanguageChange: (language: CommentLanguage) => void;
  onStartAnother: () => void;
};

const LANGUAGE_OPTIONS: Array<{ value: CommentLanguage; label: string }> = [
  { value: "ru", label: "Русский" },
  { value: "en", label: "English" },
  { value: "uk", label: "Українська" },
  { value: "de", label: "Deutsch" },
];

export function ReviewFormula({ latex }: { latex: string }) {
  if (!latex.trim()) return null;

  return (
    <div className="review-formula" lang="und">
      <BlockMath
        math={latex}
        renderError={() => <code className="formula-fallback">{latex}</code>}
      />
    </div>
  );
}

function SolutionReview({
  response,
  uiLanguage,
  commentLanguage,
  isSubmitting,
  onFeedbackLanguageChange,
  onStartAnother,
}: SolutionReviewProps) {
  const strings = translate(uiLanguage);
  const documentRef = useRef<HTMLElement>(null);

  function exportPdf() {
    document.body.classList.add("printing-review");
    window.print();
    window.setTimeout(() => document.body.classList.remove("printing-review"), 500);
  }

  return (
    <section className="review-section" aria-labelledby="review-title">
      <div className="review-toolbar">
        <div>
          <p className="review-kicker">{strings.reviewTitle}</p>
          <h2 id="review-title">{strings.result[response.result]}</h2>
        </div>
        <div className="review-controls">
          <label>
            {strings.feedbackLanguage}
            <select
              value={commentLanguage}
              onChange={(event) =>
                onFeedbackLanguageChange(event.target.value as CommentLanguage)
              }
              disabled={isSubmitting}
            >
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="secondary-button" onClick={exportPdf}>
            {strings.exportPdf}
          </button>
          <button
            type="button"
            className="primary-small-button"
            onClick={onStartAnother}
          >
            {strings.startAnother}
          </button>
        </div>
      </div>

      <article
        className="solution-document"
        ref={documentRef}
        aria-live="polite"
      >
        <header className="document-header">
          <h1>{strings.reviewTitle}</h1>
          <span className={`result-badge result-${response.result}`}>
            {strings.result[response.result]}
          </span>
          <p className="document-confidence">
            {strings.confidence}: {strings.confidenceValue[response.confidence]}
          </p>
        </header>

        {response.problemStatement && (
          <section className="document-problem">
            <h2>{strings.problem}</h2>
            <p>{response.problemStatement}</p>
          </section>
        )}

        <section className="document-steps">
          <h2>{strings.studentWork}</h2>
          {response.steps.length === 0 ? (
            <p className="document-muted">{strings.noSteps}</p>
          ) : (
            <ol>
              {response.steps.map((step) => (
                <li
                  className={`solution-step step-${step.status}`}
                  key={step.order}
                >
                  <div className="step-content">
                    <div className="step-heading">
                      <span className="step-number">
                        {strings.step} {step.order}
                      </span>
                      <span className={`step-status status-${step.status}`}>
                        {strings[step.status]}
                      </span>
                    </div>
                    {step.originalText && (
                      <p className="step-transcription">{step.originalText}</p>
                    )}
                    <ReviewFormula latex={step.expressionLatex} />
                  </div>
                  {(step.comment || step.correctionLatex ||
                    step.correctionExplanation) && (
                    <aside className="step-comment">
                      {step.comment && <p>{step.comment}</p>}
                      {(step.correctionLatex || step.correctionExplanation) && (
                        <div className="step-correction">
                          <strong>{strings.correction}</strong>
                          {step.correctionLatex && (
                            <ReviewFormula latex={step.correctionLatex} />
                          )}
                          {step.correctionExplanation && (
                            <p>{step.correctionExplanation}</p>
                          )}
                        </div>
                      )}
                    </aside>
                  )}
                  {!step.comment && step.status === "correct" && (
                    <aside className="step-comment step-comment-positive">
                      {strings.noComment}
                    </aside>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="document-assessment">
          <h2>{strings.finalAssessment}</h2>
          <p>{response.summary}</p>
          {response.feedback.length > 0 && (
            <ul className="assessment-feedback">
              {response.feedback.map((feedback, index) => (
                <li key={`${feedback.type}-${index}`}>{feedback.text}</li>
              ))}
            </ul>
          )}
          {response.correctedSteps.length > 0 && (
            <ol className="assessment-corrections">
              {response.correctedSteps.map((step, index) => (
                <li key={`${index}-${step}`}>{step}</li>
              ))}
            </ol>
          )}
        </section>

        {response.warnings.length > 0 && (
          <section className="document-warnings">
            <h2>{strings.warnings}</h2>
            <ul>
              {response.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </section>
  );
}

export default SolutionReview;
