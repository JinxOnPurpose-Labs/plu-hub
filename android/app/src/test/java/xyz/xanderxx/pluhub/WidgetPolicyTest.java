package xyz.xanderxx.pluhub;
import org.junit.Test;
import static org.junit.Assert.*;
public class WidgetPolicyTest {
 @Test public void ownerExpiryAndRecreationBoundaries()throws Exception{
  String account=new String(new char[64]).replace('\0','a'),owner=WidgetPolicy.fingerprint("synthetic-token");
  assertTrue(WidgetPolicy.snapshotValid(owner,owner,account,2000,2000,1000,1500));
  assertFalse(WidgetPolicy.snapshotValid(owner,WidgetPolicy.fingerprint("other-account-token"),account,2000,2000,1000,1500));
  assertFalse(WidgetPolicy.snapshotValid(owner,owner,account,2000,2000,1000,2000));
  assertFalse(WidgetPolicy.snapshotValid(owner,owner,account,2000,3000,1000,1500));
  assertFalse(WidgetPolicy.snapshotValid(owner,owner,"invalid-account",2000,2000,1000,1500));
  assertFalse(WidgetPolicy.snapshotValid(owner,owner,account,2000,2000,1600,1500));
 }
 @Test public void exactCodesRoutesAndResizeLimits(){
  assertTrue(WidgetPolicy.publicItem(1,"Synthetic","001234"));assertFalse(WidgetPolicy.publicItem(0,"Synthetic","001234"));
  assertFalse(WidgetPolicy.publicItem(1,"Synthetic","a\nb"));
  assertTrue(WidgetPolicy.route("code",1));assertFalse(WidgetPolicy.route("code",0));assertTrue(WidgetPolicy.route("floor",0));assertFalse(WidgetPolicy.route("javascript:bad",1));
  assertEquals(1,WidgetPolicy.visibleRows(1));assertEquals(12,WidgetPolicy.visibleRows(10000));assertTrue(WidgetPolicy.visibleRows(400)>WidgetPolicy.visibleRows(180));
 }
}
