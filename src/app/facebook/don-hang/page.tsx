import { SheetReportPage } from '@/components/SheetReport';

export default function Page() {
  return <SheetReportPage src="fb_orders" crumbs={['Bán hàng', 'Facebook']} title="Đơn hàng Facebook" />;
}
