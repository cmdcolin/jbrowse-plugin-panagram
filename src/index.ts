import Plugin from '@jbrowse/core/Plugin'
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'

import { version } from '../package.json'
import { panagramConfigSchema } from './configSchema'

import type PluginManager from '@jbrowse/core/PluginManager'

export default class PanagramPlugin extends Plugin {
  name = 'Panagram'
  version = version

  install(pluginManager: PluginManager) {
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name: 'PanagramContainmentAdapter',
          displayName: 'Panagram pan-k-mer containment',
          configSchema: panagramConfigSchema(
            'PanagramContainmentAdapter',
            samplesTsvAdapterConfigSchemaFields,
          ),
          adapterCapabilities: ['hasResolution'],
          getAdapterClass: () =>
            import('./PanagramContainmentAdapter/PanagramContainmentAdapter').then(
              r => r.default,
            ),
        }),
    )
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name: 'PanagramMultiplicityAdapter',
          displayName: 'Panagram pan-k-mer multiplicity',
          configSchema: panagramConfigSchema('PanagramMultiplicityAdapter'),
          adapterCapabilities: ['hasResolution'],
          getAdapterClass: () =>
            import('./PanagramMultiplicityAdapter/PanagramMultiplicityAdapter').then(
              r => r.default,
            ),
        }),
    )
  }
}
