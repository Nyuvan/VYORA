import React, { useMemo, useState } from 'react';
import { assessFieldObservation } from '../../domain/assessmentRules';
import { computeHistoryDiff } from '../../domain/historyDiff';
import type {
  FieldHistoryEntry,
  FieldObservation,
  FieldRecord,
  VyoraLocalStoreState,
} from '../../domain/models';
import { buildRootZoneLayers } from '../../domain/undergroundModel';
import type { BoundaryParser } from '../../data/localStore';
import {
  generateLocalId,
  loadVyoraStore,
  resetVyoraStoreToSample,
  saveVyoraStore,
} from '../../data/localStore';
import { EvidenceAssessmentPanel } from '../assessments/EvidenceAssessmentPanel';
import type { NewFieldPayload } from '../farms/FarmFieldPanel';
import { FarmFieldPanel } from '../farms/FarmFieldPanel';
import { FieldContextSummary } from '../fields/FieldContextSummary';
import type { NewFollowUpPayload } from '../history/FieldHistoryTimeline';
import { FieldHistoryTimeline } from '../history/FieldHistoryTimeline';
import type { NewObservationPayload } from '../observations/FieldScoutForm';
import { FieldScoutForm } from '../observations/FieldScoutForm';
import { RootZoneCrossSection } from '../underground/RootZoneCrossSection';

interface VyoraWorkspaceProps {
  /** Optional Zod-backed boundary parser injected from `src/types` or app shell. */
  storeParser?: BoundaryParser<VyoraLocalStoreState>;
}

export const VyoraWorkspace: React.FC<VyoraWorkspaceProps> = ({ storeParser }) => {
  const initialLoad = useMemo(() => loadVyoraStore(storeParser), [storeParser]);
  const [store, setStore] = useState<VyoraLocalStoreState>(initialLoad.state);
  const [storageWarning, setStorageWarning] = useState<string | null>(
    initialLoad.storageWarning,
  );
  const [selectedFieldId, setSelectedFieldId] = useState<string>(
    initialLoad.state.fields[0]?.id ?? '',
  );
  const [scoutFormResetKey, setScoutFormResetKey] = useState(0);

  const activeField: FieldRecord | undefined =
    store.fields.find((field) => field.id === selectedFieldId) ?? store.fields[0];

  const activeFarm = activeField
    ? store.farms.find((farm) => farm.id === activeField.farmId)
    : undefined;

  const fieldObservations = useMemo(() => {
    if (!activeField) return [];
    return store.observations
      .filter((obs) => obs.fieldId === activeField.id)
      .sort(
        (a, b) =>
          new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
      );
  }, [activeField, store.observations]);

  const latestObservation: FieldObservation | undefined = fieldObservations[0];

  const fieldHistory = useMemo(() => {
    if (!activeField) return [];
    return store.history.filter((entry) => entry.fieldId === activeField.id);
  }, [activeField, store.history]);

  const assessment = useMemo(() => {
    if (!activeField || !latestObservation) return null;
    return assessFieldObservation(activeField, latestObservation);
  }, [activeField, latestObservation]);

  const rootZoneLayers = useMemo(() => {
    if (!activeField || !latestObservation || !assessment) return [];
    return buildRootZoneLayers(activeField, latestObservation, assessment);
  }, [activeField, latestObservation, assessment]);

  const historyDiff = useMemo(() => {
    if (!activeField) return null;
    return computeHistoryDiff(activeField, fieldHistory);
  }, [activeField, fieldHistory]);

  const persistNextState = (next: VyoraLocalStoreState) => {
    setStore(next);
    const err = saveVyoraStore(next);
    setStorageWarning(err);
  };

  const handleCreateField = (payload: NewFieldPayload) => {
    const now = new Date().toISOString();
    let targetFarmId = payload.existingFarmId;
    let nextFarms = store.farms;

    if (payload.farmMode === 'new') {
      const newFarmId = generateLocalId('farm');
      targetFarmId = newFarmId;
      nextFarms = [
        ...store.farms,
        {
          id: newFarmId,
          name: payload.newFarmName,
          district: payload.newFarmDistrict,
          state: 'Bihar',
          isSample: false,
          createdAt: now,
        },
      ];
    }

    const newFieldId = generateLocalId('field');
    const newField: FieldRecord = {
      id: newFieldId,
      farmId: targetFarmId,
      name: payload.fieldName,
      crop: 'Maize',
      season: payload.season,
      areaHectares: payload.areaHectares,
      soilDescription: payload.soilDescription,
      soilDescriptionSource: 'Farmer-reported',
      soilLabAvailable: payload.soilLabAvailable,
      soilLabSummary: payload.soilLabSummary,
      isSample: false,
      createdAt: now,
    };

    const nextState: VyoraLocalStoreState = {
      ...store,
      farms: nextFarms,
      fields: [...store.fields, newField],
    };

    persistNextState(nextState);
    setSelectedFieldId(newFieldId);
  };

  const handleAddObservation = (payload: NewObservationPayload) => {
    if (!activeField) return;
    const now = new Date().toISOString();
    const observationId = generateLocalId('obs');

    const newObs: FieldObservation = {
      id: observationId,
      fieldId: activeField.id,
      recordedAt: now,
      cropStage: payload.cropStage,
      symptoms: payload.symptoms,
      standingWater: payload.standingWater,
      standingWaterHours: payload.standingWaterHours,
      waterContext: payload.waterContext,
      soilTestAvailable: payload.soilTestAvailable,
      soilTestNotes: payload.soilTestNotes,
      notes: payload.notes,
      photos: payload.photos,
      isSample: false,
    };

    const historyEntry: FieldHistoryEntry = {
      id: generateLocalId('hist'),
      fieldId: activeField.id,
      recordedAt: now,
      kind: 'observation',
      title: `Field scout (${payload.cropStage})`,
      details:
        payload.notes ||
        `Recorded ${payload.symptoms.length} visible symptom(s); standing water: ${
          payload.standingWater ? 'Yes' : 'No'
        }.`,
      observationId,
      standingWaterObserved: payload.standingWater,
      symptomsObserved: payload.symptoms,
      measuredFollowUp: payload.soilTestAvailable ? payload.soilTestNotes : undefined,
      isSample: false,
    };

    const updatedFields = payload.soilTestAvailable
      ? store.fields.map((field) =>
          field.id === activeField.id
            ? {
                ...field,
                soilLabAvailable: true,
                soilLabSummary: payload.soilTestNotes || field.soilLabSummary,
              }
            : field,
        )
      : store.fields;

    persistNextState({
      ...store,
      fields: updatedFields,
      observations: [...store.observations, newObs],
      history: [...store.history, historyEntry],
    });
  };

  const handleAddFollowUp = (payload: NewFollowUpPayload) => {
    if (!activeField) return;
    const now = new Date().toISOString();

    const newEntry: FieldHistoryEntry = {
      id: generateLocalId('hist'),
      fieldId: activeField.id,
      recordedAt: now,
      kind: payload.kind,
      title: payload.title,
      details: payload.details,
      standingWaterObserved: payload.standingWaterObserved,
      symptomsObserved: payload.symptomsObserved,
      actionTaken: payload.actionTaken,
      measuredFollowUp: payload.measuredFollowUp,
      isSample: false,
    };

    persistNextState({
      ...store,
      history: [...store.history, newEntry],
    });
  };

  const handleResetDemo = () => {
    const reset = resetVyoraStoreToSample();
    setStore(reset.state);
    setSelectedFieldId(reset.state.fields[0]?.id ?? '');
    setScoutFormResetKey((key) => key + 1);
    setStorageWarning(
      reset.storageWarning
        ? `Sample demo loaded for this session only; it was not saved to this device. ${reset.storageWarning}`
        : 'Sample demo reset and saved to this device.',
    );
  };

  return (
    <div className="vyora-workspace" id="vyora-demo-workspace">
      {storageWarning && (
        <p className="vyora-alert vyora-alert-warn" role="status">
          {storageWarning}
        </p>
      )}

      <FarmFieldPanel
        farms={store.farms}
        fields={store.fields}
        selectedFieldId={activeField?.id ?? ''}
        onSelectField={setSelectedFieldId}
        onCreateField={handleCreateField}
        onResetDemo={handleResetDemo}
      />

      {activeField && (
        <>
          <FieldContextSummary
            farm={activeFarm}
            field={activeField}
            observationCount={fieldObservations.length}
          />

          <div className="vyora-workspace-grid">
            <FieldScoutForm
              key={scoutFormResetKey}
              fieldName={activeField.name}
              onSubmitObservation={handleAddObservation}
            />

            {latestObservation && assessment ? (
              <EvidenceAssessmentPanel
                observation={latestObservation}
                assessment={assessment}
              />
            ) : (
              <section className="vyora-card">
                <h2 className="vyora-heading-sm">Evidence-Based Assessment</h2>
                <p className="vyora-muted-text">
                  No field observation recorded yet for {activeField.name}. Submit a Field Scout
                  entry to inspect evidence, missing data, and conservative next checks.
                </p>
              </section>
            )}
          </div>

          {latestObservation && rootZoneLayers.length > 0 && (
            <RootZoneCrossSection
              observation={latestObservation}
              layers={rootZoneLayers}
            />
          )}

          <FieldHistoryTimeline
            field={activeField}
            entries={fieldHistory}
            diffSummary={historyDiff}
            onAddFollowUp={handleAddFollowUp}
          />
        </>
      )}
    </div>
  );
};
