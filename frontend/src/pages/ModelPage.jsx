import React, { useEffect, useState } from 'react';
import { api, errorText, pct } from '../api/api';
import { BarList, ErrorBox, Loading, SectionTitle, Stat } from '../ui/kit';

const NAMES = {
  works_overtime: 'Overtime (5+ h a week)', JobLevel: 'Job level', stock_option_level: 'Stock options', total_working_years: 'Total experience',
  environment_satisfaction: 'Work environment', tenure_months: 'Time in the company', job_involvement: 'Job involvement',
  business_travel: 'Business travel', engagement_score: 'Engagement', num_companies_worked: 'Past employers',
  WorkLifeBalance: 'Work-life balance', pay_ratio: 'Pay vs. same level', time_since_promotion_months: 'Time since promotion',
};

export default function ModelPage() {
  const [card, setCard] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.getModelCard().then(setCard).catch((e) => setError(errorText(e))); }, []);
  if (error) return <ErrorBox text={error} />;
  if (!card) return <Loading />;
  const m = card.metrics;

  return (
    <div className="space-y-8">
      <header>
        <div className="label">How the model works · trained {card.trained}</div>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">An honest look at the risk score</h1>
        <p className="mt-2 max-w-3xl text-[14px] text-haze">
          A gradient-boosted tree model (XGBoost, {card.model.n_estimators} small trees of depth {card.model.max_depth}) trained on {card.rows.toLocaleString()} past employees
          from IBM's public HR attrition sample, where {pct(card.base_rate)} left. It reads 13 work facts. Each score is explained with SHAP values, so every point of risk has a named reason.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="ROC AUC" value={m.roc_auc.toFixed(3)} note={`± ${m.roc_auc_spread}, on people the model never saw`} />
        <Stat label="Brier score" value={m.brier_score.toFixed(3)} note="lower is better; 0.135 = always guess 16%" />
        <Stat label="High band precision" value={pct(m.high_band.precision)} note="of people flagged High really left" tone="text-coral" />
        <Stat label="High band recall" value={pct(m.high_band.recall)} note="of leavers were flagged High" />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <SectionTitle index="01" title="What the bands mean">From {m.method.toLowerCase()}.</SectionTitle>
          <table className="w-full text-left text-[13px]">
            <thead><tr className="border-b border-plum-3">{['Band', 'Score', 'Share of people', 'Of them, left'].map((h) => <th key={h} className="label py-2 font-normal">{h}</th>)}</tr></thead>
            <tbody>
              <tr className="border-b border-plum-3/50"><td className="py-2 text-coral">High</td><td className="num">{pct(card.bands.high_from)}+</td><td className="num">{pct(m.high_band.share_of_people)}</td><td className="num">{pct(m.high_band.share_who_left)}</td></tr>
              <tr className="border-b border-plum-3/50"><td className="py-2 text-amber">Medium</td><td className="num">{pct(card.bands.medium_from)}–{pct(card.bands.high_from)}</td><td className="num">{pct(m.medium_band.share_of_people)}</td><td className="num">{pct(m.medium_band.share_who_left)}</td></tr>
              <tr><td className="py-2 text-mint">Low</td><td className="num">under {pct(card.bands.medium_from)}</td><td className="num">{pct(m.low_band.share_of_people)}</td><td className="num">{pct(m.low_band.share_who_left)}</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-[12px] text-haze">Plain accuracy is {pct(m.accuracy_at_50)}, but always guessing "stays" already gets {pct(m.always_stays_accuracy)}, so we don't lead with it.</p>
        </div>
        <div className="card p-5">
          <SectionTitle index="02" title="Which facts matter most">Share of the model's total gain. Each fact can only push risk in the direction that makes sense (for example, more overtime never lowers it).</SectionTitle>
          <BarList rows={Object.entries(card.feature_gain_share).map(([k, v]) => ({ key: k, label: NAMES[k] || k, value: v }))} format={pct} />
        </div>
      </section>

      <section className="card p-5">
        <SectionTitle index="03" title="Fairness check">
          Age, gender and marital status are never used. These tables show how the model still treats those groups, using the same cross-validated scores.
        </SectionTitle>
        <div className="grid gap-6 lg:grid-cols-3">
          {Object.entries(card.fairness || {}).map(([name, rows]) => (
            <div key={name}>
              <div className="label mb-2">{name}</div>
              <table className="w-full text-left text-[12px]">
                <thead><tr className="border-b border-plum-3 text-haze">{['Group', 'People', 'Left', 'Flagged High', 'AUC'].map((h) => <th key={h} className="py-1.5 pr-2 font-normal">{h}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.group} className="border-b border-plum-3/40">
                      <td className="py-1.5 pr-2">{r.group}</td>
                      <td className="num pr-2">{r.people}</td>
                      <td className="num pr-2">{pct(r.left)}</td>
                      <td className="num pr-2">{pct(r.flaggedHigh)}</td>
                      <td className={`num ${r.rocAuc != null && r.rocAuc < 0.76 ? 'text-amber' : ''}`}>{r.rocAuc?.toFixed(2) ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[13px] text-bone/85">
          What this shows: men and women are flagged at similar rates and the model is about as accurate for both. Younger and single people are flagged more often,
          but they also left more often in the data. The model is less accurate for people over 40 and for married people (AUC in amber), so treat their scores with extra care.
        </p>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <SectionTitle index="04" title="Limits" />
          <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-bone/85">
            <li>The training data is a public sample of made-up employees, not your company. Check it on your own people with the exit log before trusting it fully.</li>
            <li>It shows which facts go with leaving, not what causes it. A plan step's new score is the model's estimate, not a promise.</li>
            <li>Overtime in the data is only yes or no. Nirnaya counts 5 or more hours a week as yes.</li>
            <li>Pay is compared with the median pay for the same job level (a compa-ratio), so it works in any currency.</li>
            <li>Never use the score as the only reason for a decision about a person. It is a prompt to have a conversation.</li>
          </ul>
        </div>
        <div className="card p-5">
          <SectionTitle index="05" title="The other helpers" />
          <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-bone/85">
            <li><b>Policy helper:</b> keyword search with synonyms plus a small local meaning model. It quotes the policy word for word. On 30 questions written after tuning was finished, it found the right section 24 times (80%). When unsure, it refuses and lists the closest sections.</li>
            <li><b>Resume reader:</b> rules, not a language model. It only fills what the text says; anything missing stays empty.</li>
            <li><b>Retention plan:</b> rules from the person's own reasons; each step re-runs the model and quotes a policy.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
