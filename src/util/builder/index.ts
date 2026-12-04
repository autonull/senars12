/**
 * Builder infrastructure — unified fluent builder pattern.
 */

export {
  BaseBuilder,
  type BuilderStepRecord,
  type BuilderFactory,
  createBuilderFactory,
  type ValidStep,
  type StepValidationResult,
  validateSteps,
  FluentBuilderMixin,
  type FluentBuilder,
  type BuilderConfig,
  type BuilderStep,
} from './base';