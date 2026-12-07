import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {Popover} from '@astryxdesign/core/Popover';
import {Selector} from '@astryxdesign/core/Selector';
import {useMemo} from 'react';
import {type BoardFilters, countMakers, type Mounting, MOUNTINGS} from '../lib/board-filters';
import type {BoardSummary} from '../lib/board-summary';

export type MenuFilters = Pick<BoardFilters, 'maker' | 'mounting' | 'priceFrom' | 'priceTo'>;
export const NO_MENU_FILTERS: MenuFilters = {maker: null, mounting: null, priceFrom: null, priceTo: null};
export const countMenuFilters = ({maker, mounting, priceFrom, priceTo}: MenuFilters) =>
  Number(!!maker) + Number(!!mounting) + Number(priceFrom !== null || priceTo !== null);

const mountingOptions = Object.entries(MOUNTINGS).map(([value, {label}]) => ({value, label}));

export function FilterMenu({boards, filters, onChange, isOpen, onOpenChange}: {
  boards: BoardSummary[] | null; filters: MenuFilters; onChange: (patch: Partial<MenuFilters>) => void;
  isOpen: boolean; onOpenChange: (isOpen: boolean) => void;
}) {
  const makers = useMemo(() => countMakers(boards ?? []).map(({maker, count}) => ({value: maker, label: `${maker} (${count})`})), [boards]);
  const active = countMenuFilters(filters);
  const price = (key: 'priceFrom' | 'priceTo', label: string, placeholder: string) => (
    <NumberInput label={label} placeholder={placeholder} value={filters[key]} min={0} max={999_999} step={50} isIntegerOnly isWheelEnabled={false} hasClear
      onChange={value => onChange({[key]: value || null})} />
  );
  return (
    <Popover label="Lọc phím" placement="below" alignment="end" width="min(340px, calc(100vw - 24px))" padding={4} isOpen={isOpen} onOpenChange={onOpenChange} closeButtonLabel="Đóng"
      content={
        <div className="filters">
          <Selector label="Maker" placeholder="Tất cả" options={makers} value={filters.maker} hasClear hasSearch searchPlaceholder="Tìm maker" emptySearchText="Không có maker này"
            onChange={maker => onChange({maker})} />
          <Selector label="Mounting" placeholder="Tất cả" options={mountingOptions} value={filters.mounting} hasClear
            onChange={mounting => onChange({mounting: mounting as Mounting | null})} />
          <div className="filters-price">{price('priceFrom', 'Giá từ (USD)', '0')}{price('priceTo', 'Đến (USD)', 'Không giới hạn')}</div>
          <p>Tính theo giá chợ, phím chưa có giá chợ thì theo retail.</p>
          <div className="filters-end">
            <Button label="Xoá bộ lọc" isDisabled={!active} onClick={() => onChange(NO_MENU_FILTERS)} />
            <Button label="Xong" variant="primary" onClick={() => onOpenChange(false)} />
          </div>
        </div>
      }>
      <Button label={active ? `Lọc (${active})` : 'Lọc'} icon={<Icon icon="funnel" />} isDisabled={!boards} />
    </Popover>
  );
}
