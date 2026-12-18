import React, { useRef } from 'react';
import { CompletedLetterRecord, SyncStatus } from '../types/practiceHistory';
import './PracticeHistorySidebar.css';

interface PracticeHistorySidebarProps {
    records: CompletedLetterRecord[];
    selectedRecordId: string | null;
    studentName?: string;
    testCode?: string | null;
    syncStatus?: SyncStatus;
    onSelectRecord: (record: CompletedLetterRecord) => void;
    onExportSession: () => void;
    onImportSession: (file: File) => void;
}

function formatTime(timestamp: number): string {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const SYNC_LABELS: Record<SyncStatus, string> = {
    'local-only': 'Modo local',
    idle: 'Listo para enviar',
    syncing: 'Sincronizando...',
    synced: 'Guardado en clase',
    'pending-offline': 'Pendiente sin conexión',
    error: 'Error al sincronizar',
};

export const PracticeHistorySidebar: React.FC<PracticeHistorySidebarProps> = ({
    records,
    selectedRecordId,
    studentName,
    testCode,
    syncStatus,
    onSelectRecord,
    onExportSession,
    onImportSession,
}) => {
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            onImportSession(file);
        }
        e.target.value = '';
    };

    return (
        <aside className="history-sidebar" aria-label="Historial de letras completadas">
            <div className="history-sidebar-header">
                <h2 className="history-sidebar-title">Historial de sesión</h2>
                <span className="history-count-badge">{records.length}</span>
            </div>

            {(studentName || testCode || syncStatus) && (
                <div className="history-student-banner">
                    {studentName && (
                        <div className="history-student-name" title={studentName}>
                            {studentName}
                        </div>
                    )}
                    <div className="history-student-meta">
                        {testCode && <span className="history-code-pill">{testCode}</span>}
                        {syncStatus && (
                            <span className={`history-sync-pill ${syncStatus}`}>
                                {SYNC_LABELS[syncStatus]}
                            </span>
                        )}
                    </div>
                </div>
            )}

            <div className="history-io-bar">
                <button
                    type="button"
                    className="history-io-btn export"
                    onClick={onExportSession}
                    disabled={records.length === 0}
                    title="Exportar archivo JSON con todos los intentos de trazos de la sesión"
                >
                    ⬇ Exportar sesión
                </button>
                <button
                    type="button"
                    className="history-io-btn import"
                    onClick={() => fileInputRef.current?.click()}
                    title="Importar reproducciones de letras desde un archivo JSON"
                >
                    ⬆ Importar
                </button>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    aria-label="Seleccionar archivo JSON de sesión para importar"
                />
            </div>

            {records.length === 0 ? (
                <div className="history-empty">
                    <p>Aún no has completado ninguna letra en esta sesión.</p>
                    <span>Completa una letra para grabar todos sus trazos o importa una sesión guardada.</span>
                </div>
            ) : (
                <ul className="history-list">
                    {records.map((item, idx) => {
                        const isSelected = item.id === selectedRecordId;
                        const accClass =
                            item.accuracy >= 80 ? 'high' : item.accuracy >= 50 ? 'medium' : 'low';
                        const errorCount = item.strokes.filter((s) => s.status === 'error').length;

                        return (
                            <li key={item.id}>
                                <button
                                    type="button"
                                    className={`history-item-btn ${isSelected ? 'selected' : ''}`}
                                    onClick={() => onSelectRecord(item)}
                                    title={`Reproducir trazo de "${item.char}" (${item.accuracy}%${errorCount > 0 ? `, ${errorCount} errores` : ''})`}
                                >
                                    <span className="history-index">#{idx + 1}</span>
                                    <span className="history-char-box">{item.char}</span>
                                    <div className="history-meta">
                                        <span className={`history-accuracy ${accClass}`}>
                                            {item.accuracy}%
                                            {errorCount > 0 && (
                                                <span className="history-error-pill">
                                                    {' '}· {errorCount} {errorCount === 1 ? 'error' : 'errores'}
                                                </span>
                                            )}
                                        </span>
                                        <span className="history-time">{formatTime(item.completedAt)}</span>
                                    </div>
                                    <span className="history-play-icon" aria-hidden="true">
                                        ▶
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </aside>
    );
};

export default PracticeHistorySidebar;
