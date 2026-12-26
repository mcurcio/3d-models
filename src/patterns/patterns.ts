/**
 * Pattern system for distributing objects with constraint-based positioning.
 * 
 * This module provides the Pattern class for creating arrays of objects
 * with various distribution strategies: fixed spacing, fixed count, fill,
 * fit, and adaptive (constraint-solving) distribution.
 * 
 * @module patterns
 */

import { Model3d } from '../core/index.js';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { AnchoredModel } from '../core/anchored.js';
import type { Length } from '../units/index.js';
import type { FeatureReference } from '../geometry/index.js';
import modeling from '@jscad/modeling';

const { union } = modeling.booleans;
const { translate } = modeling.transforms;

/** Distribution strategy for pattern generation */
export type DistributionType = 'fixed' | 'fill' | 'fit' | 'adaptive';

/** Configuration for pattern generation with constraints */
export interface PatternConfig {
  /** Axis or feature to distribute along */
  readonly along: 'x' | 'y' | 'z' | FeatureReference;
  readonly count?: number;
  readonly minCount?: number;
  readonly maxCount?: number;
  readonly spacing?: Length;
  readonly minSpacing?: Length;
  readonly maxSpacing?: Length;
  readonly distribution?: DistributionType;
}

interface DistributionStrategy {
  readonly type: DistributionType;
  readonly count?: number;
  readonly spacing?: number;
  readonly minSpacing?: number;
  readonly maxSpacing?: number;
}

/** A pattern of repeated objects distributed along an axis or feature */
export class Pattern extends Model3d {
  private strategy: DistributionStrategy;
  private length: number;
  
  constructor(
    private template: AnchoredModel,
    private config: PatternConfig
  ) { 
    super();
    this.length = this.computeLength();
    this.strategy = this.selectStrategy();
  }
  
  private computeLength(): number {
    if (typeof this.config.along === 'string') {
      const bounds = this.template.getBounds();
      switch (this.config.along) {
        case 'x': return bounds.width;
        case 'y': return bounds.height;
        case 'z': return bounds.depth;
      }
    }
    return this.template.getBounds().width;
  }
  
  private selectStrategy(): DistributionStrategy {
    const spacing = this.config.spacing ? (this.config.spacing as number) : undefined;
    const minSpacing = this.config.minSpacing ? (this.config.minSpacing as number) : undefined;
    const maxSpacing = this.config.maxSpacing ? (this.config.maxSpacing as number) : undefined;
    
    if (this.config.distribution) {
      return { type: this.config.distribution, count: this.config.count, spacing, minSpacing, maxSpacing };
    }
    
    if (this.config.count !== undefined && spacing !== undefined) {
      return { type: 'fixed', count: this.config.count, spacing };
    }
    if (spacing !== undefined) return { type: 'fill', spacing };
    if (this.config.count !== undefined) return { type: 'fit', count: this.config.count };
    
    throw new Error('Pattern requires count, spacing, or explicit distribution strategy');
  }
  
  private computePositions(): number[] {
    switch (this.strategy.type) {
      case 'fixed': return this.computeFixedPositions();
      case 'fill': return this.computeFillPositions();
      case 'fit': return this.computeFitPositions();
      case 'adaptive': return this.computeAdaptivePositions();
      default: throw new Error(`Unknown distribution type: ${this.strategy.type}`);
    }
  }
  
  private computeFixedPositions(): number[] {
    const count = this.strategy.count ?? 1;
    const spacing = this.strategy.spacing ?? this.length;
    const totalSpan = spacing * (count - 1);
    const start = (this.length - totalSpan) / 2;
    return Array.from({ length: count }, (_, i) => (start + i * spacing) / this.length);
  }
  
  private computeFillPositions(): number[] {
    const spacing = this.strategy.spacing ?? this.length;
    const count = Math.floor(this.length / spacing) + 1;
    return Array.from({ length: count }, (_, i) => (i * spacing) / this.length);
  }
  
  private computeFitPositions(): number[] {
    const count = this.strategy.count ?? 1;
    if (count === 1) return [0.5];
    return Array.from({ length: count }, (_, i) => i / (count - 1));
  }
  
  private computeAdaptivePositions(): number[] {
    const targetCount = this.strategy.count ?? 10;
    const minSpacing = this.strategy.minSpacing ?? 0;
    const maxSpacing = this.strategy.maxSpacing ?? this.length;
    
    const minPossible = Math.max(1, Math.floor(this.length / maxSpacing) + 1);
    const maxPossible = Math.floor(this.length / minSpacing) + 1;
    
    let bestCount = targetCount;
    if (bestCount < minPossible) bestCount = minPossible;
    if (bestCount > maxPossible) bestCount = maxPossible;
    
    if (bestCount === 1) return [0.5];
    return Array.from({ length: bestCount }, (_, i) => i / (bestCount - 1));
  }
  
  render(): Geom3 {
    const positions = this.computePositions();
    const axis = typeof this.config.along === 'string' ? this.config.along : 'x';
    
    const geometries: Geom3[] = positions.map(pos => {
      const translation: [number, number, number] = [0, 0, 0];
      const offset = pos * this.length;
      
      switch (axis) {
        case 'x': translation[0] = offset; break;
        case 'y': translation[1] = offset; break;
        case 'z': translation[2] = offset; break;
      }
      
      return translate(translation, this.template.render());
    });
    
    return geometries.length > 0 ? union(geometries) : this.template.render();
  }
}

/** Creates a pattern of the given template */
export function pattern(template: AnchoredModel, config: PatternConfig): Pattern {
  return new Pattern(template, config);
}

/** Convenience namespace for common pattern presets */
export const Patterns = {
  x(template: AnchoredModel, config: Omit<PatternConfig, 'along'>): Pattern {
    return pattern(template, { ...config, along: 'x' });
  },
  
  y(template: AnchoredModel, config: Omit<PatternConfig, 'along'>): Pattern {
    return pattern(template, { ...config, along: 'y' });
  },
  
  z(template: AnchoredModel, config: Omit<PatternConfig, 'along'>): Pattern {
    return pattern(template, { ...config, along: 'z' });
  },
  
  fixed(template: AnchoredModel, count: number, spacing: Length, along: PatternConfig['along'] = 'x'): Pattern {
    return pattern(template, { along, count, spacing, distribution: 'fixed' });
  },
  
  fill(template: AnchoredModel, spacing: Length, along: PatternConfig['along']): Pattern {
    return pattern(template, { along, spacing, distribution: 'fill' });
  },
  
  fit(template: AnchoredModel, count: number, along: PatternConfig['along']): Pattern {
    return pattern(template, { along, count, distribution: 'fit' });
  },
  
  adaptive(template: AnchoredModel, targetCount: number, minSpacing: Length, maxSpacing: Length, along: PatternConfig['along'] = 'x'): Pattern {
    return pattern(template, { along, count: targetCount, minSpacing, maxSpacing, distribution: 'adaptive' });
  }
} as const;
