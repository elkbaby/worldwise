import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

const MapInteractionContext = createContext();

function MapInteractionProvider({ children }) {
  const [hoveredRecordId, setHoveredRecordId] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);
  const [selectionEvent, setSelectionEvent] = useState(null);
  const [dragPreview, setDragPreview] = useState(null);

  const requestRecordFocus = useCallback((recordId) => {
    setFocusRequest({ recordId, token: Date.now() + Math.random() });
  }, []);

  const announceSelection = useCallback((recordId, source) => {
    setSelectionEvent({ recordId, source, token: Date.now() + Math.random() });
  }, []);

  const clearDragPreview = useCallback(() => setDragPreview(null), []);

  const value = useMemo(
    () => ({
      hoveredRecordId,
      setHoveredRecordId,
      focusRequest,
      requestRecordFocus,
      selectionEvent,
      announceSelection,
      dragPreview,
      setDragPreview,
      clearDragPreview,
    }),
    [
      announceSelection,
      clearDragPreview,
      dragPreview,
      focusRequest,
      hoveredRecordId,
      requestRecordFocus,
      selectionEvent,
    ],
  );

  return (
    <MapInteractionContext.Provider value={value}>
      {children}
    </MapInteractionContext.Provider>
  );
}

function useMapInteraction() {
  const context = useContext(MapInteractionContext);
  if (!context)
    throw new Error(
      "useMapInteraction must be used inside MapInteractionProvider",
    );
  return context;
}

export { MapInteractionProvider, useMapInteraction };
