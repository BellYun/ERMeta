import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CompositionAffinityEvidence } from "@/features/character/lib/characterAffinityComposition";
import type {
  CompositionMemberDuty,
  TrioCompositionInsight,
} from "@/features/synergy/lib/synergyComposition";
import { cn } from "@/shared/lib/utils";

interface CompositionAnalysisPanelProps {
  compositionInsight: TrioCompositionInsight;
  affinityEvidence?: CompositionAffinityEvidence;
  ordered: { char: number; weapon: number }[];
  getCharName: (code: number) => string;
}

export function CompositionAnalysisPanel({
  compositionInsight,
  affinityEvidence,
  ordered,
  getCharName,
}: CompositionAnalysisPanelProps) {
  const t = useTranslations("synergyComboCard");
  const compositionAnalysisTitle = t.has("composition.title")
    ? t("composition.title")
    : `${t("composition.rolesLabel")} · ${t("composition.powerSpikeLabel")}`;
  const combatDoctrine = compositionInsight.combatDoctrine;
  const successfulPrototype = affinityEvidence?.prototype;
  const doctrineFeatureLabels = combatDoctrine
    ? [
        t(
          `composition.combatDoctrine.features.damageDelivery.${combatDoctrine.features.damageDelivery}`
        ),
        t(
          `composition.combatDoctrine.features.accessMethod.${combatDoctrine.features.accessMethod}`
        ),
        t(
          `composition.combatDoctrine.features.frontlineStructure.${combatDoctrine.features.frontlineStructure}`
        ),
      ]
    : [];
  const doctrineRows = combatDoctrine
    ? [
        {
          label: t("composition.combatDoctrine.labels.winCondition"),
          text: t(`composition.combatDoctrine.statements.${combatDoctrine.winCondition}`),
        },
        {
          label: t("composition.combatDoctrine.labels.opening"),
          text: t(`composition.combatDoctrine.statements.${combatDoctrine.opening}`),
        },
        {
          label: t("composition.combatDoctrine.labels.failure"),
          text: t(`composition.combatDoctrine.statements.${combatDoctrine.failure}`),
        },
      ]
    : [];
  const orderedMemberDuties = combatDoctrine
    ? ordered
        .map(({ char, weapon }) =>
          combatDoctrine.memberDuties.find(
            (duty) => duty.character === char && duty.weapon === weapon
          )
        )
        .filter((duty): duty is CompositionMemberDuty => Boolean(duty))
    : [];
  const affinityMemberByKey = new Map(
    (affinityEvidence?.members ?? []).map((member) => [
      `${member.characterCode}_${member.weapon}`,
      member,
    ])
  );

  return (
    <div className="border-t border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface-2)_72%,transparent)] px-2 py-1.5">
      <div
        data-composition-explanation
        data-composition-pattern={compositionInsight.pattern}
        className="text-xs leading-5 sm:text-[13px]"
      >
        <div className="border-b border-[var(--color-border)] pb-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-accent-foreground)]" />
            <p className="text-sm font-bold text-[var(--color-foreground)]">
              {compositionAnalysisTitle}
            </p>
          </div>
          <p
            data-composition-pattern-summary
            className="mt-1.5 leading-5 text-[var(--color-muted-foreground)]"
          >
            <span className="font-bold text-[var(--color-foreground)]">
              {t(`composition.patterns.${compositionInsight.pattern}`)}
              {": "}
            </span>
            {t(`composition.patternDescriptions.${compositionInsight.pattern}`)}
          </p>
        </div>
        {/* Hallmark · component: composition role summary · genre: modern-minimal
         * theme: Mineral Signal · critique: P5 H5 E4 S5 R5 V4
         */}
        {successfulPrototype ? (
          <div
            data-successful-composition-prototype={successfulPrototype.match}
            className="mt-1.5 border-y border-[var(--color-border)] py-1.5"
          >
            <p className="text-sm font-bold text-[var(--color-foreground)]">
              {t("composition.prototype.title")}
            </p>
            <div className="mt-1 grid lg:grid-cols-3">
              {orderedMemberDuties.map((duty, dutyIndex) => {
                const classification = affinityMemberByKey.get(
                  `${duty.character}_${duty.weapon}`
                )?.classification;
                const newType = classification
                  ? [classification.role, classification.groupName, classification.subtype]
                      .filter(
                        (value, index, values) => Boolean(value) && values.indexOf(value) === index
                      )
                      .join(" · ")
                  : null;

                return (
                  <div
                    key={`${duty.character}_${duty.weapon}`}
                    data-prototype-member-duty={`${duty.character}_${duty.weapon}`}
                    className={cn(
                      "min-w-0 py-1.5 first:pt-0 last:pb-0 lg:px-1.5 lg:py-0 lg:first:pl-0 lg:last:pr-0",
                      dutyIndex > 0 &&
                        "border-t border-[var(--color-border)] lg:border-l lg:border-t-0"
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[var(--color-foreground)]">
                        {getCharName(duty.character)}
                      </span>
                      <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-foreground)]">
                        {t(`composition.combatTasks.${duty.task}`)}
                      </span>
                      {duty.secondaryTask ? (
                        <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-muted-foreground)]">
                          {t("composition.combatDoctrine.labels.dutySecondary")}
                          {" · "}
                          {t(`composition.combatTasks.${duty.secondaryTask}`)}
                        </span>
                      ) : null}
                    </div>
                    {newType ? (
                      <p
                        data-character-type={`${duty.character}_${duty.weapon}`}
                        className="mt-1 min-w-0 break-words text-[10px] font-semibold text-[var(--color-accent-foreground)] sm:text-[11px]"
                      >
                        {newType}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[var(--color-muted-foreground)]">
                      <span className="font-bold text-[var(--color-foreground)]">
                        {t("composition.combatDoctrine.labels.dutyAction")}
                        {": "}
                      </span>
                      {t(`composition.combatDoctrine.memberActions.${duty.action}`)}
                    </p>
                    <p className="mt-0.5 text-[var(--color-muted-foreground)]">
                      <span className="font-bold text-rose-600 dark:text-rose-300">
                        {t("composition.combatDoctrine.labels.dutyAvoid")}
                        {": "}
                      </span>
                      {t(`composition.combatDoctrine.memberAvoids.${duty.avoid}`)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
        <div className="mt-1.5 space-y-1">
          <div
            data-combat-doctrine
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]/55 p-1.5"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="mr-1 text-sm font-bold text-[var(--color-foreground)]">
                {t("composition.combatDoctrine.title")}
              </p>
              {doctrineFeatureLabels.map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-2)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-muted-foreground)]"
                >
                  {label}
                </span>
              ))}
            </div>
            <dl className="mt-2 space-y-1.5">
              {doctrineRows.map((row, index) => (
                <div
                  key={row.label}
                  data-combat-doctrine-rule={index + 1}
                  className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-1.5"
                >
                  <dt className="font-bold text-[var(--color-foreground)]">{row.label}</dt>
                  <dd className="text-[var(--color-muted-foreground)]">{row.text}</dd>
                </div>
              ))}
            </dl>
            {!successfulPrototype ? (
              <div className="mt-2.5 border-t border-[var(--color-border)] pt-2">
                <p className="font-bold text-[var(--color-foreground)]">
                  {t("composition.combatDoctrine.memberDutyTitle")}
                </p>
                <div className="mt-1.5 grid gap-1.5 lg:grid-cols-3">
                  {orderedMemberDuties.map((duty) => (
                    <div
                      key={`${duty.character}_${duty.weapon}`}
                      data-combat-member-duty={`${duty.character}_${duty.weapon}`}
                      className="rounded border border-[var(--color-border)] bg-[var(--color-surface-2)]/65 p-2"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[var(--color-foreground)]">
                          {getCharName(duty.character)}
                        </span>
                        <span className="rounded-full bg-[var(--color-accent)]/12 px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-accent-foreground)]">
                          {t(`composition.combatTasks.${duty.task}`)}
                        </span>
                        {duty.secondaryTask ? (
                          <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-muted-foreground)]">
                            {t("composition.combatDoctrine.labels.dutySecondary")}
                            {" · "}
                            {t(`composition.combatTasks.${duty.secondaryTask}`)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[var(--color-muted-foreground)]">
                        <span className="font-bold text-[var(--color-foreground)]">
                          {t("composition.combatDoctrine.labels.dutyAction")}
                          {": "}
                        </span>
                        {t(`composition.combatDoctrine.memberActions.${duty.action}`)}
                      </p>
                      <p className="mt-0.5 text-[var(--color-muted-foreground)]">
                        <span className="font-bold text-rose-600 dark:text-rose-300">
                          {t("composition.combatDoctrine.labels.dutyAvoid")}
                          {": "}
                        </span>
                        {t(`composition.combatDoctrine.memberAvoids.${duty.avoid}`)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
