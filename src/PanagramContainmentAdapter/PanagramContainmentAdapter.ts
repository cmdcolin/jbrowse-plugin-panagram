import { SimpleFeature } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import PanagramBitmapAdapter from '../PanagramBitmapAdapter'
import { containmentRaw } from '../panagramIndex'

import type { PanagramOptions } from '../PanagramBitmapAdapter'
import type { Feature, Region } from '@jbrowse/core/util'

const EMPTY_RAW = {
  starts: new Int32Array(0),
  ends: new Int32Array(0),
  scores: new Float32Array(0),
  count: 0,
}

export default class PanagramContainmentAdapter extends PanagramBitmapAdapter {
  private async wantedGenomes(opts: PanagramOptions) {
    const { layout } = await this.setup(opts)
    const wanted = opts.sources?.length
      ? new Set(opts.sources.map(s => s.name))
      : undefined
    return layout.genomes
      .map((name, index) => ({ name, index }))
      .filter(({ name }) => !wanted || wanted.has(name))
  }

  public async getSources(_regions: Region[]) {
    const { layout } = await this.setup()
    return layout.genomes.map((name, index) => ({
      name,
      source: name,
      anchor: index === layout.anchorIndex,
    }))
  }

  public async getValueDomain(): Promise<[number, number]> {
    return [0, 1]
  }

  public async getMultiSourceFeatureArraysMulti(
    regions: Region[],
    opts: PanagramOptions = {},
  ) {
    const { layout } = await this.setup(opts)
    const binned = await this.fetchBinned(regions, opts)
    const genomes = await this.wantedGenomes(opts)
    return genomes.map(({ name, index }) => ({
      source: name,
      raws: binned.map(b =>
        b ? containmentRaw(b, index, layout.genomes.length) : EMPTY_RAW,
      ),
    }))
  }

  public getFeatures(region: Region, opts: PanagramOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const perSource = await this.getMultiSourceFeatureArraysMulti(
        [region],
        opts,
      )
      for (const { source, raws } of perSource) {
        const raw = raws[0]!
        for (let i = 0; i < raw.count; i++) {
          observer.next(
            new SimpleFeature({
              uniqueId: `${source}-${region.refName}-${raw.starts[i]}`,
              refName: region.refName,
              start: raw.starts[i]!,
              end: raw.ends[i]!,
              score: raw.scores[i]!,
              source,
            }),
          )
        }
      }
      observer.complete()
    }, opts.signal)
  }
}
