import React, { useState } from 'react';
import type { EffectInstance, EffectType } from '../types';
import {
  EFFECT_CATALOG,
  getEffectDefinition,
} from '../utils/effects';

interface EffectControlsPanelProps {
  effects: EffectInstance[];
  clipCount: number;
  onAddEffect: (type: EffectType) => void;
  onToggleEffect: (fxId: string) => void;
  onUpdateParam: (fxId: string, key: string, value: number) => void;
  onResetEffect: (fxId: string) => void;
  onMoveEffect: (fxId: string, dir: -1 | 1) => void;
  onRemoveEffect: (fxId: string) => void;
  onClearEffects: () => void;
  onSyncEffectsToAll: () => void;
}

export const EffectControlsPanel: React.FC<EffectControlsPanelProps> = ({
  effects,
  clipCount,
  onAddEffect,
  onToggleEffect,
  onUpdateParam,
  onResetEffect,
  onMoveEffect,
  onRemoveEffect,
  onClearEffects,
  onSyncEffectsToAll,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="fx-controls-wrap">
      {/* Top Action Strip */}
      <div className="fx-rack-toolbar">
        <div className="fx-add-dropdown-wrap">
          <button
            className="flat-tool-btn active"
            onClick={() => setMenuOpen((o) => !o)}
          >
            + 添加效果 ▾
          </button>
          {menuOpen && (
            <div className="fx-dropdown-menu">
              {EFFECT_CATALOG.map((def) => (
                <button
                  key={def.type}
                  className="fx-dropdown-item"
                  onClick={() => {
                    onAddEffect(def.type);
                    setMenuOpen(false);
                  }}
                >
                  <span className="fx-dropdown-name">{def.name}</span>
                  <span className="fx-dropdown-tag">{def.shortTag}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="fx-rack-actions">
          {effects.length > 0 && clipCount > 1 && (
            <button
              className="flat-tool-btn"
              onClick={onSyncEffectsToAll}
              title="将当前效果栈复制到时间线全部片段"
            >
              同步全部
            </button>
          )}
          {effects.length > 0 && (
            <button
              className="flat-tool-btn"
              onClick={onClearEffects}
              title="清空当前片段所有效果"
            >
              清空
            </button>
          )}
        </div>
      </div>

      {/* Stacked Effect Instances (Top -> Bottom Execution Order) */}
      {effects.length === 0 ? (
        <div className="empty-hint">
          当前片段未挂载效果
          <br />
          点击上方「+ 添加效果」或从左侧「效果」库点选叠加
        </div>
      ) : (
        <div className="fx-stack-list">
          {effects.map((fx, index) => {
            const def = getEffectDefinition(fx.type);
            const isCollapsed = Boolean(collapsedIds[fx.id]);

            return (
              <div
                key={fx.id}
                className={`fx-node ${fx.enabled ? 'enabled' : 'bypassed'}`}
              >
                <div
                  className="fx-node-header"
                  onClick={() => toggleCollapse(fx.id)}
                >
                  <div className="fx-node-left">
                    <button
                      className={`fx-switch-badge ${fx.enabled ? 'on' : 'off'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleEffect(fx.id);
                      }}
                      title={fx.enabled ? '点击旁路关闭此效果' : '点击启用此效果'}
                    >
                      fx
                    </button>
                    <span className="caret">{isCollapsed ? '▸' : '▾'}</span>
                    <span className="fx-node-title">{def.name}</span>
                  </div>

                  <div
                    className="fx-node-btns"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      className="fx-mini-act"
                      disabled={index === 0}
                      onClick={() => onMoveEffect(fx.id, -1)}
                      title="上移渲染顺序"
                    >
                      ↑
                    </button>
                    <button
                      className="fx-mini-act"
                      disabled={index === effects.length - 1}
                      onClick={() => onMoveEffect(fx.id, 1)}
                      title="下移渲染顺序"
                    >
                      ↓
                    </button>
                    <button
                      className="fx-mini-act"
                      onClick={() => onResetEffect(fx.id)}
                      title="重置参数默认值"
                    >
                      复位
                    </button>
                    <button
                      className="fx-mini-act danger"
                      onClick={() => onRemoveEffect(fx.id)}
                      title="移除效果"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="fx-node-body">
                    {def.params.map((schema) => {
                      const val = fx.params[schema.key] ?? schema.defaultValue;
                      if (schema.choices) {
                        return (
                          <div key={schema.key} className="slider-row">
                            <div className="slider-label">
                              <span>{schema.label}</span>
                            </div>
                            <div className="seg-row three">
                              {schema.choices.map((ch) => (
                                <button
                                  key={ch.value}
                                  className={`mini-btn ${val === ch.value ? 'active' : ''}`}
                                  onClick={() =>
                                    onUpdateParam(fx.id, schema.key, ch.value)
                                  }
                                >
                                  {ch.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      }

                      const formatted =
                        schema.min < 0 && val > 0
                          ? `+${val}${schema.unit || ''}`
                          : `${val}${schema.unit || ''}`;

                      return (
                        <div key={schema.key} className="slider-row">
                          <div
                            className="slider-label"
                            onDoubleClick={() =>
                              onUpdateParam(fx.id, schema.key, schema.defaultValue)
                            }
                            title="双击恢复默认值"
                          >
                            <span>{schema.label}</span>
                            <span className="slider-val">{formatted}</span>
                          </div>
                          <input
                            type="range"
                            min={schema.min}
                            max={schema.max}
                            step={schema.step}
                            value={val}
                            onDoubleClick={() =>
                              onUpdateParam(fx.id, schema.key, schema.defaultValue)
                            }
                            onChange={(e) =>
                              onUpdateParam(fx.id, schema.key, Number(e.target.value))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
