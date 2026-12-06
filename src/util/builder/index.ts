/**
 * Builder infrastructure — unified fluent builder pattern.
 */

export {
  BaseBuilder,
  type BuilderConfig,
  type BuilderFactory,
  type BuilderStep,
  type BuilderStepRecord,
  createBuilderFactory,
  type FluentBuilder,
  FluentBuilderMixin,
  type StepValidationResult,
  type ValidStep,
  validateSteps,
} from './base';
