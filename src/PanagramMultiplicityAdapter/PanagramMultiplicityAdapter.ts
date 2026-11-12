import { SimpleFeature } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import PanagramBitmapAdapter from '../PanagramBitmapAdapter'
import { multiplicityRaw } from '../panagramIndex'

import type { PanagramOptions } from '../PanagramBitmapAdapter'
import type { Feature, Region } from '@jbrowse/core/util'

const EMPTY_RAW = {
  starts: new Int32Array(0),
  ends: new Int32Array(0),
  scores: new Float32Array(0),
  count: 0,
}

export default class PanagramMultiplicityAdapter extends PanagramBitmapAdapter {
  public async getValueDomain(opts: PanagramOptions = {}) {
    const { layout } = await this.setup(opts)
    const domain: [number, number] = [0, layout.genomes.length]
    return domain
  }

  public async getFeatureArrays(regions: Region[], opts: PanagramOptions = {}) {
    const binned = await this.fetchBinned(regions, opts)
    return binned.map(b => (b ? multiplicityRaw(b) : EMPTY_RAW))
  }

  public getFeatures(region: Region, opts: PanagramOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const [raw] = await this.getFeatureArrays([region], opts)
      for (let i = 0; i < raw!.count; i++) {
        observer.next(
          new SimpleFeature({
            uniqueId: `${region.refName}-${raw!.starts[i]}`,
            refName: region.refName,
            start: raw!.starts[i]!,
            end: raw!.ends[i]!,
            score: raw!.scores[i]!,
          }),
        )
      }
      observer.complete()
    }, opts.signal)
  }
}
