import { BgzfFilehandle } from '@gmod/bgzf-filehandle'
import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { formatBytes, updateStatus } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'

import {
  binBitmap,
  binWidthFor,
  entrySpan,
  parseChroms,
  parseGenomes,
  zoomRangeFor,
} from './panagramIndex'

import type { BinnedBitmap, PanagramLayout } from './panagramIndex'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Region } from '@jbrowse/core/util'

export interface PanagramOptions extends BaseOptions {
  bpPerPx?: number
  resolution?: number
  sources?: { name: string }[]
}

export default abstract class PanagramBitmapAdapter extends BaseFeatureDataAdapter {
  private setupP?: Promise<{ layout: PanagramLayout; bitmap: BgzfFilehandle }>

  private async setupPre(opts?: BaseOptions) {
    const step: number = this.getConf('step')
    const anchor: string = this.getConf('anchor')
    const [chrsText, samplesText] = await updateStatus(
      'Downloading Panagram index',
      opts?.statusCallback ?? (() => {}),
      () =>
        Promise.all([
          openLocation(
            this.getConf('chrsLocation'),
            this.pluginManager,
          ).readFile('utf8'),
          openLocation(
            this.getConf('samplesLocation'),
            this.pluginManager,
          ).readFile('utf8'),
        ]),
    )
    const { genomes, anchorIndex } = parseGenomes(samplesText, anchor)
    return {
      layout: {
        chroms: parseChroms(chrsText, step),
        genomes,
        anchorIndex,
        nbytes: Math.ceil(genomes.length / 8),
        step,
      },
      bitmap: new BgzfFilehandle({
        filehandle: openLocation(
          this.getConf('bitmapLocation'),
          this.pluginManager,
        ),
        gziFilehandle: openLocation(
          this.getConf('gziLocation'),
          this.pluginManager,
        ),
      }),
    }
  }

  protected async setup(opts?: BaseOptions) {
    this.setupP ??= this.setupPre(opts).catch((e: unknown) => {
      this.setupP = undefined
      throw e
    })
    return this.setupP
  }

  public async getRefNames(opts?: BaseOptions) {
    const { layout } = await this.setup(opts)
    return [...layout.chroms.keys()]
  }

  protected async binWidth(opts: PanagramOptions) {
    const { layout } = await this.setup(opts)
    const { bpPerPx = 0, resolution = 1 } = opts
    return binWidthFor(bpPerPx / resolution, layout.step)
  }

  public async getZoomRange(opts: PanagramOptions = {}) {
    const { layout } = await this.setup(opts)
    return zoomRangeFor(await this.binWidth(opts), layout.step)
  }

  public async getRegionByteSize(
    regions: Region[],
    opts: PanagramOptions = {},
  ) {
    const { layout } = await this.setup(opts)
    const binWidth = await this.binWidth(opts)
    let bytes = 0
    for (const { refName, start, end } of regions) {
      const chrom = layout.chroms.get(refName)
      const span = chrom
        ? entrySpan(chrom, start, end, binWidth, layout.step)
        : undefined
      bytes += span ? span.entryCount * layout.nbytes : 0
    }
    return bytes
  }

  protected async fetchBinned(
    regions: Region[],
    opts: PanagramOptions,
  ): Promise<(BinnedBitmap | undefined)[]> {
    const { layout, bitmap } = await this.setup(opts)
    const binWidth = await this.binWidth(opts)
    const bytes = await this.getRegionByteSize(regions, opts)
    const limit: number = this.getConf('fetchSizeLimit')
    if (bytes > limit) {
      throw new Error(
        `Zoom in to see Panagram data: this view reads ${formatBytes(bytes)} of bitmap, over the ${formatBytes(limit)} fetchSizeLimit`,
      )
    }
    return updateStatus(
      'Downloading Panagram bitmap',
      opts.statusCallback ?? (() => {}),
      () =>
        Promise.all(
          regions.map(async ({ refName, start, end }) => {
            const chrom = layout.chroms.get(refName)
            const span = chrom
              ? entrySpan(chrom, start, end, binWidth, layout.step)
              : undefined
            return chrom && span
              ? binBitmap(
                  await bitmap.read(
                    span.entryCount * layout.nbytes,
                    (chrom.entryOffset + span.firstEntry) * layout.nbytes,
                  ),
                  layout,
                  chrom,
                  span.alignedStart,
                  binWidth,
                )
              : undefined
          }),
        ),
    )
  }
}
