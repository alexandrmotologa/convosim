'use client';

import React, { useMemo, useState } from 'react';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { CheckCircle, Play, UploadSimple, WarningCircle } from '@phosphor-icons/react';
import { PolicySpec, PolicySpecSchema } from '@convosim/fsm';

interface PolicyEditorDrawerProps {
  activeSpec: PolicySpec;
  onApplyCustomSpec: (spec: PolicySpec) => void;
  onResetPreset: () => void;
}

export function PolicyEditorDrawer({
  activeSpec,
  onApplyCustomSpec,
  onResetPreset,
}: PolicyEditorDrawerProps) {
  const [yamlText, setYamlText] = useState<string>(() => stringifyYaml(activeSpec));

  React.useEffect(() => {
    setYamlText(stringifyYaml(activeSpec));
  }, [activeSpec]);

  const validation = useMemo(() => {
    try {
      const parsed = parseYaml(yamlText);
      const spec = PolicySpecSchema.parse(parsed);
      return { valid: true as const, spec, error: null };
    } catch (err) {
      return {
        valid: false as const,
        spec: null,
        error: err instanceof Error ? err.message : 'Invalid YAML specification',
      };
    }
  }, [yamlText]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setYamlText(text);
    e.target.value = '';
  };

  return (
    <div className="mt-3 border-t border-[#1E242D] pt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="policy-yaml-editor"
            className="text-xs font-semibold text-[#F1F5F9]"
          >
            Policy specification (.convosim.yaml)
          </label>
          {validation.valid ? (
            <span className="pill-nowrap inline-flex items-center gap-1 rounded border border-emerald-800 bg-emerald-950/60 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              <CheckCircle size={12} weight="bold" aria-hidden="true" />
              {`Valid (${validation.spec.fsm.states.length} states)`}
            </span>
          ) : (
            <span className="pill-nowrap inline-flex items-center gap-1 rounded border border-red-800 bg-red-950/60 px-2 py-0.5 font-mono text-[11px] text-red-300">
              <WarningCircle size={12} weight="bold" aria-hidden="true" />
              Schema error
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="pill-nowrap inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white">
            <UploadSimple size={14} aria-hidden="true" />
            Upload YAML
            <input
              type="file"
              accept=".yaml,.yml"
              onChange={(e) => void handleFileUpload(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={onResetPreset}
            className="pill-nowrap rounded border border-[#2A3342] bg-[#131922] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
          >
            Reset to preset
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => {
              if (validation.valid) {
                onApplyCustomSpec(validation.spec);
              }
            }}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play size={13} weight="fill" aria-hidden="true" />
            Apply &amp; Run Spec
          </button>
        </div>
      </div>

      <textarea
        id="policy-yaml-editor"
        value={yamlText}
        onChange={(e) => setYamlText(e.target.value)}
        rows={10}
        spellCheck={false}
        className="w-full rounded border border-[#2A3342] bg-[#090B0E] p-3 font-mono text-xs text-[#E2E8F0] focus:border-sky-500 focus:outline-none"
      />

      {!validation.valid && validation.error ? (
        <div
          role="alert"
          className="rounded border border-red-800 bg-red-950/70 px-3 py-2 font-mono text-xs text-red-200"
        >
          {validation.error}
        </div>
      ) : null}
    </div>
  );
}
