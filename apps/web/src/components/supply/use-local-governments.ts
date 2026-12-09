"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { ChoiceGroup } from "@/components/app/place/ChoicePicker";
import { fetchLocalGovernments } from "@/lib/places/actions";
import type { StateOption } from "@/lib/places/reference";

/**
 * THE STATE AND LOCAL GOVERNMENT PICKERS' DATA, FOR A REGISTRATION FORM.
 *
 * Lifted out of the owner form on 9 December 2026, when the agent form began
 * asking where the agent lives with the same two pickers, so the two forms
 * load, cache and reset the list the same way rather than in two copies.
 *
 * The 37 states come down with the page; the local governments arrive only
 * when a state is chosen or the picker is opened, because nobody on a metered
 * connection should pay for 774 rows before they have decided to answer.
 */
export function useLocalGovernments(states: StateOption[]) {
  const [lgas, setLgas] = useState<ChoiceGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const loadedState = useRef("");

  const load = useCallback(async (code: string) => {
    if (code === "" || loadedState.current === code) return;
    loadedState.current = code;
    setLoading(true);
    try {
      const result = await fetchLocalGovernments(code);
      setLgas(
        result.ok && result.data.length > 0
          ? [
              {
                category: "",
                options: result.data.map((r) => ({
                  code: r.code,
                  name: r.name,
                })),
              },
            ]
          : []
      );
    } catch {
      /* The picker's own empty state explains that the list would not load. */
      setLgas([]);
      loadedState.current = "";
    } finally {
      setLoading(false);
    }
  }, []);

  /** A new state was chosen: forget the old list, then load the new one. */
  const changeState = useCallback(
    (code: string) => {
      setLgas([]);
      loadedState.current = "";
      if (code) void load(code);
    },
    [load]
  );

  const stateGroups: ChoiceGroup[] = useMemo(
    () => [
      {
        category: "",
        options: states.map((s) => ({ code: s.code, name: s.name })),
      },
    ],
    [states]
  );

  const stateName = useCallback(
    (code: string) => states.find((s) => s.code === code)?.name ?? "",
    [states]
  );

  return { lgas, loading, load, changeState, stateGroups, stateName };
}
