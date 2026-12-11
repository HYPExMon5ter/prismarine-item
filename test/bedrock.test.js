/* eslint-env mocha */

const expect = require('expect').default
const mcData = require('minecraft-data')

// 0.14 to 1.0 are Pocket Edition, with item formats of their own
const versions = mcData.versions.bedrock.filter(({ majorVersion }) => !['0.14', '0.15', '1.0'].includes(majorVersion))

for (const { minecraftVersion } of versions) {
  const version = 'bedrock_' + minecraftVersion

  describe('items on ' + version, () => {
    const registry = require('prismarine-registry')(version)
    const Item = require('prismarine-item')(registry)
    const usesAuxValue = ['1.16.201', '1.16.210'].includes(minecraftVersion)
    const make = (name, count = 1) => new Item(registry.itemsByName[name].id, count)
    const extraOf = networkItem => usesAuxValue ? networkItem : networkItem.extra

    it('keeps every item through toNotch and fromNotch', () => {
      for (const { id, name } of registry.itemsArray) {
        if (name === 'air') continue
        const networkItem = Item.toNotch(new Item(id, 1))
        expect(networkItem.network_id).toBe(id)
        const item = Item.fromNotch(networkItem)
        expect(item.name).toBe(name)
        expect(item.count).toBe(1)
      }
    })

    it('writes the count and metadata where the version has them', () => {
      const item = new Item(registry.itemsByName.arrow.id, 5, 3)
      const networkItem = Item.toNotch(item)
      if (usesAuxValue) {
        expect(networkItem.auxiliary_value).toBe((3 << 8) | 5)
        expect(networkItem).not.toHaveProperty('extra')
      } else {
        expect(networkItem).toMatchObject({ count: 5, metadata: 3 })
        expect(networkItem).not.toHaveProperty('auxiliary_value')
      }
      expect(Item.fromNotch(networkItem)).toMatchObject({ name: 'arrow', count: 5, metadata: 3 })
    })

    it('sends air and an empty slot as 0', () => {
      for (const empty of [null, make('air', 0)]) {
        // 1.26.20+ writes every field of an empty slot
        expect(Item.toNotch(empty)).toStrictEqual({ network_id: 0, count: 0, metadata: 0, has_stack_id: 0, stack_id: undefined, block_runtime_id: 0, extra: undefined })
        expect(Item.fromNotch(Item.toNotch(empty))).toBe(null)
      }
    })

    it('keeps the blocks an adventure mode item works on', () => {
      const item = make('stone')
      item.blocksCanPlaceOn = ['dirt']
      item.blocksCanDestroy = ['minecraft:stone', 'grass']
      const networkItem = Item.toNotch(item)
      expect(extraOf(networkItem).can_place_on).toStrictEqual(['minecraft:dirt'])
      expect(extraOf(networkItem).can_destroy).toStrictEqual(['minecraft:stone', 'minecraft:grass'])
      const read = Item.fromNotch(networkItem)
      expect(read.blocksCanPlaceOn).toStrictEqual([['minecraft:dirt']])
      expect(read.blocksCanDestroy).toStrictEqual([['minecraft:stone'], ['minecraft:grass']])
    })

    it('keeps enchantments', () => {
      const item = make('diamond_sword')
      item.enchants = [{ name: 'sharpness', lvl: 5 }]
      expect(Item.fromNotch(Item.toNotch(item)).enchants).toStrictEqual([{ name: 'sharpness', lvl: 5 }])
    })

    if (!usesAuxValue) {
      it('sends a stack id only when there is one', () => {
        expect(Item.toNotch(make('stick'))).toMatchObject({ has_stack_id: true, stack_id_type: 'item_stack_net_id', stack_id: expect.any(Number) })
        expect(Item.toNotch(make('stick'), false)).toMatchObject({ has_stack_id: 0, stack_id_type: undefined, stack_id: undefined })
        const item = Item.fromNotch(Item.toNotch(make('stick'), false))
        expect(Item.toNotch(item)).toMatchObject({ has_stack_id: 0, stack_id: undefined })
      })

      it('keeps the block state the server sent', () => {
        const networkItem = { ...Item.toNotch(make('stone')), block_runtime_id: 1234 }
        expect(Item.toNotch(Item.fromNotch(networkItem)).block_runtime_id).toBe(1234)
      })
    }
  })
}
