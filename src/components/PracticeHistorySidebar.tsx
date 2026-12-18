import React from 'react';
import { CompletedLetterRecord } from '../types/practiceHistory';
import './PracticeHistorySidebar.css';

interface PracticeHistorySidebarProps {
    records: CompletedLetterRecord[];
    selectedRecordId: string | null;
    onSelectRecord: (record: CompletedLetterRecord) => void;
}

function formatTime(timestamp: number): string {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const PracticeHistorySidebar: React.FC<PracticeHistorySidebarProps> = ({
    records,
    selectedRecordId,
    onSelectRecord,
}) => {
    return (
        <aside className="history-sidebar" aria-label="Historial de letras completadas">
            <div className="history-sidebar-header">
                <h2 className="history-sidebar-title">Historial de sesión</h2>
                <span className="history-count-badge">{records.length}</span>
            </div>

            {records.length === 0 ? (
                <div className="history-empty">
                    <p>Aún no has completado ninguna letra en esta sesión.</p>
                    <span>Completa una letra para grabar su trazo y reproducirlo aquí.</span>
                </div>
            ) : (
                <ul className="history-list">
                    {records.map((item, idx) => {
                        const isSelected = item.id === selectedRecordId;
                        const accClass =
                            item.accuracy >= 80 ? 'high' : item.accuracy >= 50 ? 'medium' : 'low';

                        return (
                            <li key={item.id}>
                                <button
                                    type="button"
                                    className={`history-item-btn ${isSelected ? 'selected' : ''}`}
                                    onClick={() => onSelectRecord(item)}
                                    title={`Reproducir trazo de "${item.char}" (${item.accuracy}%)`}
                                >
                                    <span className="history-index">#{idx + 1}</span>
                                    <span className="history-char-box">{item.char}</span>
                                    <div className="history-meta">
                                        <span className={`history-accuracy ${accClass}`}>
                                            {item.accuracy}% precisión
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