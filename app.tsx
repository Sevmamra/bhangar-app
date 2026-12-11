import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
  SafeAreaView,
  StatusBar,
  Modal,
  Linking,
  Share,
  Platform,
  ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Ionicons } from '@expo/vector-icons';

Notifications.setNotificationHandler({
  handleNotification: async () =>
    ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    } as any),
});

// --- TYPES ---
interface Customer {
  id: string;
  name: string;
  phone: string;
  society: string;
  flat: string;
}

interface Pickup {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  society: string;
  flat: string;
  date: string; // YYYY-MM-DD
  time: string; // e.g., 10:30 AM
  note: string;
  status: 'pending' | 'completed';
  amountPaid?: number;
  itemsCollected?: string;
  completedAt?: string;
}

type MainTab = 'home' | 'customers' | 'settings';
type AddStep = 'societies' | 'societyCustomers' | 'scheduleForm';

// --- HELPERS ---
const getFormattedDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseTimeToMinutes = (timeStr: string) => {
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
};

export default function App() {
  // Navigation State
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [routeFilter, setRouteFilter] = useState<'today' | 'upcoming' | 'completed'>('today');

  // Data State
  const [societies, setSocieties] = useState<string[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [pickups, setPickups] = useState<Pickup[]>([]);

  // Search States
  const [customerSearch, setCustomerSearch] = useState('');
  const [societySearch, setSocietySearch] = useState('');

  // Center "+" Schedule Flow Modal
  const [isAddFlowOpen, setIsAddFlowOpen] = useState(false);
  const [addStep, setAddStep] = useState<AddStep>('societies');
  const [selectedSociety, setSelectedSociety] = useState('');
  const [selectedCustomerForSchedule, setSelectedCustomerForSchedule] = useState<Customer | null>(null);

  // Schedule Form State
  const [schedDate, setSchedDate] = useState(getFormattedDate(0));
  const [schedHour, setSchedHour] = useState('10');
  const [schedMinute, setSchedMinute] = useState('00');
  const [schedPeriod, setSchedPeriod] = useState<'AM' | 'PM'>('AM');
  const [schedNote, setSchedNote] = useState('');

  // New Customer Modal State
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustSociety, setNewCustSociety] = useState('');
  const [newCustFlat, setNewCustFlat] = useState('');

  // Complete Pickup Modal State
  const [completingPickup, setCompletingPickup] = useState<Pickup | null>(null);
  const [paidAmount, setPaidAmount] = useState('');
  const [collectedItems, setCollectedItems] = useState('');

  // Customer History Modal State
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);

  // Settings: Add Society State
  const [newSocietyName, setNewSocietyName] = useState('');

  // Load Initial Data
  useEffect(() => {
    loadAllData();
    Notifications.requestPermissionsAsync();
  }, []);

  const loadAllData = async () => {
    try {
      const [sData, cData, pData] = await Promise.all([
        AsyncStorage.getItem('bpb_societies'),
        AsyncStorage.getItem('bpb_customers'),
        AsyncStorage.getItem('bpb_pickups'),
      ]);
      if (sData) setSocieties(JSON.parse(sData));
      if (cData) setCustomers(JSON.parse(cData));
      if (pData) setPickups(JSON.parse(pData));
    } catch (e) {
      console.log('Load error:', e);
    }
  };

  const saveSocieties = async (list: string[]) => {
    setSocieties(list);
    await AsyncStorage.setItem('bpb_societies', JSON.stringify(list));
  };

  const saveCustomers = async (list: Customer[]) => {
    setCustomers(list);
    await AsyncStorage.setItem('bpb_customers', JSON.stringify(list));
  };

  const savePickups = async (list: Pickup[]) => {
    setPickups(list);
    await AsyncStorage.setItem('bpb_pickups', JSON.stringify(list));
  };

  // --- ACTIONS ---
  const handleCall = (phone: string) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`);
  };

  const openAddFlow = () => {
    setSocietySearch('');
    setAddStep('societies');
    setIsAddFlowOpen(true);
  };

  const openNewCustomerModal = (prefillSociety = '') => {
    setNewCustName('');
    setNewCustPhone('');
    setNewCustSociety(prefillSociety);
    setNewCustFlat('');
    setIsNewCustomerModalOpen(true);
  };

  const handleSaveNewCustomer = async () => {
    const name = newCustName.trim();
    const phone = newCustPhone.trim();
    const society = newCustSociety.trim();
    const flat = newCustFlat.trim();

    if (!name || !phone || !society || !flat) {
      Alert.alert('Missing Details', 'Please fill in Name, Phone, Society, and Flat No.');
      return;
    }

    const newCustomer: Customer = {
      id: Date.now().toString(),
      name,
      phone,
      society,
      flat,
    };

    const updatedCustomers = [...customers, newCustomer];
    await saveCustomers(updatedCustomers);

    if (!societies.some((s) => s.toLowerCase() === society.toLowerCase())) {
      await saveSocieties([...societies, society].sort());
    }

    setIsNewCustomerModalOpen(false);
    Alert.alert('Customer Added', `${name} has been saved to ${society}.`);
  };

  const handleSchedulePickup = async () => {
    if (!selectedCustomerForSchedule) return;
    const hr = parseInt(schedHour, 10);
    const min = parseInt(schedMinute, 10);

    if (isNaN(hr) || hr < 1 || hr > 12 || isNaN(min) || min < 0 || min > 59) {
      Alert.alert('Invalid Time', 'Enter a valid hour (1-12) and minute (00-59).');
      return;
    }

    const formattedTime = `${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')} ${schedPeriod}`;

    const newPickup: Pickup = {
      id: Date.now().toString(),
      customerId: selectedCustomerForSchedule.id,
      customerName: selectedCustomerForSchedule.name,
      customerPhone: selectedCustomerForSchedule.phone,
      society: selectedCustomerForSchedule.society,
      flat: selectedCustomerForSchedule.flat,
      date: schedDate,
      time: formattedTime,
      note: schedNote.trim(),
      status: 'pending',
    };

    const updatedPickups = [...pickups, newPickup];
    await savePickups(updatedPickups);

    // Schedule Exact Local Notification
    try {
      const [y, m, d] = schedDate.split('-').map(Number);
      let triggerHr = hr;
      if (schedPeriod === 'PM' && triggerHr !== 12) triggerHr += 12;
      if (schedPeriod === 'AM' && triggerHr === 12) triggerHr = 0;

      const triggerDate = new Date(y, m - 1, d, triggerHr, min, 0);
      if (triggerDate.getTime() > Date.now()) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Pickup Reminder: ${newPickup.society}`,
            body: `Flat ${newPickup.flat} (${newPickup.customerName}) at ${formattedTime}`,
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
          } as any,
        });
      }
    } catch (e) {
      console.log('Notification schedule error:', e);
    }

    setSchedNote('');
    setIsAddFlowOpen(false);
    setActiveTab('home');
    setRouteFilter(schedDate === getFormattedDate(0) ? 'today' : 'upcoming');
    Alert.alert('Scheduled', `Pickup scheduled for ${newPickup.customerName} on ${schedDate} at ${formattedTime}.`);
  };

  const handleCompletePickup = async () => {
    if (!completingPickup) return;
    const amount = parseFloat(paidAmount) || 0;

    const updated = pickups.map((p) =>
      p.id === completingPickup.id
        ? {
            ...p,
            status: 'completed' as const,
            amountPaid: amount,
            itemsCollected: collectedItems.trim() || 'Scrap collected',
            completedAt: new Date().toISOString(),
          }
        : p
    );

    await savePickups(updated);
    setCompletingPickup(null);
    setPaidAmount('');
    setCollectedItems('');
  };

  const handleAddSociety = async () => {
    const name = newSocietyName.trim();
    if (!name) return;
    if (societies.some((s) => s.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Duplicate', 'This society already exists.');
      return;
    }
    await saveSocieties([...societies, name].sort());
    setNewSocietyName('');
  };

  const handleDeleteSociety = (name: string) => {
    Alert.alert('Delete Society', `Remove "${name}" from society list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => saveSocieties(societies.filter((s) => s !== name)),
      },
    ]);
  };

  const handleExportBackup = async () => {
    try {
      const backup = JSON.stringify({ societies, customers, pickups }, null, 2);
      await Share.share({
        title: 'Bholenath Pasti Bhandar Backup',
        message: backup,
      });
    } catch (e) {
      Alert.alert('Export Failed', 'Could not export data.');
    }
  };

  // --- COMPUTED DATA ---
  const todayStr = getFormattedDate(0);

  const todayStats = useMemo(() => {
    const todayItems = pickups.filter((p) => p.date === todayStr);
    const pending = todayItems.filter((p) => p.status === 'pending').length;
    const completed = todayItems.filter((p) => p.status === 'completed').length;
    const totalPaid = todayItems
      .filter((p) => p.status === 'completed')
      .reduce((sum, p) => sum + (p.amountPaid || 0), 0);
    return { pending, completed, totalPaid };
  }, [pickups, todayStr]);

  const filteredRoutePickups = useMemo(() => {
    let list = pickups;
    if (routeFilter === 'today') {
      list = pickups.filter((p) => p.date === todayStr && p.status === 'pending');
    } else if (routeFilter === 'upcoming') {
      list = pickups.filter((p) => p.date > todayStr && p.status === 'pending');
    } else {
      list = pickups.filter((p) => p.status === 'completed');
    }
    return [...list].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time);
    });
  }, [pickups, routeFilter, todayStr]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.society.toLowerCase().includes(q) ||
        c.flat.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredSocieties = useMemo(() => {
    const q = societySearch.toLowerCase();
    return societies.filter((s) => s.toLowerCase().includes(q));
  }, [societies, societySearch]);

  const customerHistory = useMemo(() => {
    if (!viewingCustomer) return [];
    return pickups
      .filter((p) => p.customerId === viewingCustomer.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [pickups, viewingCustomer]);

  // --- RENDER SCREENS ---
  const renderHomeScreen = () => (
    <View style={styles.screenBody}>
      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{todayStats.pending}</Text>
          <Text style={styles.summaryLabel}>Pending Today</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{todayStats.completed}</Text>
          <Text style={styles.summaryLabel}>Completed</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryValue, { color: '#0D9488' }]}>₹{todayStats.totalPaid}</Text>
          <Text style={styles.summaryLabel}>Paid Today</Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.segmentRow}>
        {(['today', 'upcoming', 'completed'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.segmentBtn, routeFilter === tab && styles.segmentBtnActive]}
            onPress={() => setRouteFilter(tab)}
          >
            <Text style={[styles.segmentText, routeFilter === tab && styles.segmentTextActive]}>
              {tab === 'today' ? "Today's Route" : tab === 'upcoming' ? 'Upcoming' : 'Completed'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filteredRoutePickups}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardSociety}>{item.society}</Text>
                <Text style={styles.cardCustomer}>
                  Flat {item.flat} • {item.customerName}
                </Text>
              </View>
              <View style={styles.timeBadge}>
                <Ionicons name="time-outline" size={14} color="#0F172A" />
                <Text style={styles.timeBadgeText}>{item.time}</Text>
              </View>
            </View>

            {item.date !== todayStr && (
              <Text style={styles.cardDate}>Date: {item.date}</Text>
            )}

            {!!item.note && <Text style={styles.cardNote}>Note: {item.note}</Text>}

            {item.status === 'completed' ? (
              <View style={styles.completedBox}>
                <Text style={styles.completedAmount}>Paid: ₹{item.amountPaid || 0}</Text>
                <Text style={styles.completedItems}>Items: {item.itemsCollected}</Text>
              </View>
            ) : (
              <View style={styles.cardActionRow}>
                <TouchableOpacity
                  style={styles.callBtn}
                  onPress={() => handleCall(item.customerPhone)}
                >
                  <Ionicons name="call-outline" size={16} color="#0F172A" />
                  <Text style={styles.callBtnText}>{item.customerPhone}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.completeBtn}
                  onPress={() => {
                    setCompletingPickup(item);
                    setPaidAmount('');
                    setCollectedItems('');
                  }}
                >
                  <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.completeBtnText}>Complete</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="calendar-outline" size={44} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No pickups found</Text>
            <Text style={styles.emptySub}>Tap the + button below to schedule a pickup.</Text>
          </View>
        }
      />
    </View>
  );

  const renderCustomersScreen = () => (
    <View style={styles.screenBody}>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, phone, society..."
            placeholderTextColor="#94A3B8"
            value={customerSearch}
            onChangeText={setCustomerSearch}
          />
        </View>
        <TouchableOpacity style={styles.topAddBtn} onPress={() => openNewCustomerModal()}>
          <Ionicons name="person-add-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filteredCustomers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => setViewingCustomer(item)}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardSociety}>{item.name}</Text>
                <Text style={styles.cardCustomer}>
                  {item.society} • Flat {item.flat}
                </Text>
                <Text style={styles.cardPhone}>{item.phone}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="people-outline" size={44} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No customers yet</Text>
            <Text style={styles.emptySub}>Tap the top-right button to add a customer.</Text>
          </View>
        }
      />
    </View>
  );

  const renderSettingsScreen = () => (
    <ScrollView style={styles.screenBody} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
      <Text style={styles.sectionTitle}>Manage Societies</Text>
      <View style={styles.card}>
        <View style={styles.inlineInputRow}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 10 }]}
            placeholder="Enter new society name"
            placeholderTextColor="#94A3B8"
            value={newSocietyName}
            onChangeText={setNewSocietyName}
          />
          <TouchableOpacity style={styles.primarySmallBtn} onPress={handleAddSociety}>
            <Text style={styles.primarySmallBtnText}>Add</Text>
          </TouchableOpacity>
        </View>

        {societies.map((soc) => (
          <View key={soc} style={styles.societyManageRow}>
            <Text style={styles.societyManageText}>{soc}</Text>
            <TouchableOpacity onPress={() => handleDeleteSociety(soc)}>
              <Ionicons name="trash-outline" size={18} color="#EF4444" />
            </TouchableOpacity>
          </View>
        ))}
        {societies.length === 0 && (
          <Text style={styles.mutedText}>No societies added yet.</Text>
        )}
      </View>

      <Text style={styles.sectionTitle}>Data & Backup</Text>
      <View style={styles.card}>
        <TouchableOpacity style={styles.settingActionRow} onPress={handleExportBackup}>
          <View style={styles.settingActionLeft}>
            <Ionicons name="cloud-download-outline" size={20} color="#0F172A" />
            <Text style={styles.settingActionText}>Export Data Backup</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>
      </View>

      <Text style={styles.versionText}>Bholenath Pasti Bhandar • v1.0</Text>
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0F172A" barStyle="light-content" />

      {/* Top App Bar */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Bholenath Pasti Bhandar</Text>
          <Text style={styles.headerSub}>
            {activeTab === 'home'
              ? 'Route Management'
              : activeTab === 'customers'
              ? 'Customer Directory'
              : 'Settings'}
          </Text>
        </View>
      </View>

      {/* Main Content */}
      {activeTab === 'home' && renderHomeScreen()}
      {activeTab === 'customers' && renderCustomersScreen()}
      {activeTab === 'settings' && renderSettingsScreen()}

      {/* Bottom Navigation Bar */}
      <View style={styles.bottomNav}>
        <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab('home')}>
          <Ionicons
            name={activeTab === 'home' ? 'map' : 'map-outline'}
            size={22}
            color={activeTab === 'home' ? '#0D9488' : '#64748B'}
          />
          <Text style={[styles.navLabel, activeTab === 'home' && styles.navLabelActive]}>Route</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab('customers')}>
          <Ionicons
            name={activeTab === 'customers' ? 'people' : 'people-outline'}
            size={22}
            color={activeTab === 'customers' ? '#0D9488' : '#64748B'}
          />
          <Text style={[styles.navLabel, activeTab === 'customers' && styles.navLabelActive]}>
            Customers
          </Text>
        </TouchableOpacity>

        {/* Center + Button */}
        <TouchableOpacity style={styles.centerFab} onPress={openAddFlow}>
          <Ionicons name="add" size={30} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab('settings')}>
          <Ionicons
            name={activeTab === 'settings' ? 'settings' : 'settings-outline'}
            size={22}
            color={activeTab === 'settings' ? '#0D9488' : '#64748B'}
          />
          <Text style={[styles.navLabel, activeTab === 'settings' && styles.navLabelActive]}>
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {/* MODAL 1: CENTER "+" SCHEDULE FLOW */}
      <Modal visible={isAddFlowOpen} animationType="slide">
        <SafeAreaView style={styles.container}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => {
                if (addStep === 'scheduleForm') setAddStep('societyCustomers');
                else if (addStep === 'societyCustomers') setAddStep('societies');
                else setIsAddFlowOpen(false);
              }}
              style={styles.iconBtn}
            >
              <Ionicons
                name={addStep === 'societies' ? 'close' : 'arrow-back'}
                size={24}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            <Text style={styles.modalHeaderTitle}>
              {addStep === 'societies'
                ? 'Select Society'
                : addStep === 'societyCustomers'
                ? selectedSociety
                : 'Schedule Pickup'}
            </Text>

            {addStep !== 'scheduleForm' ? (
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() =>
                  openNewCustomerModal(addStep === 'societyCustomers' ? selectedSociety : '')
                }
              >
                <Ionicons name="add-circle-outline" size={26} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 32 }} />
            )}
          </View>

          {addStep === 'societies' && (
            <View style={styles.screenBody}>
              <View style={styles.searchRow}>
                <View style={styles.searchBox}>
                  <Ionicons name="search-outline" size={18} color="#64748B" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search society..."
                    placeholderTextColor="#94A3B8"
                    value={societySearch}
                    onChangeText={setSocietySearch}
                  />
                </View>
              </View>
              <FlatList
                data={filteredSocieties}
                keyExtractor={(item) => item}
                contentContainerStyle={{ padding: 16 }}
                renderItem={({ item }) => {
                  const count = customers.filter((c) => c.society === item).length;
                  return (
                    <TouchableOpacity
                      style={styles.card}
                      onPress={() => {
                        setSelectedSociety(item);
                        setAddStep('societyCustomers');
                      }}
                    >
                      <View style={styles.cardHeaderRow}>
                        <View>
                          <Text style={styles.cardSociety}>{item}</Text>
                          <Text style={styles.cardCustomer}>{count} Customers</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
                      </View>
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>No societies found</Text>
                    <Text style={styles.emptySub}>
                      Tap the + icon at the top-right to add a new customer and society.
                    </Text>
                  </View>
                }
              />
            </View>
          )}

          {addStep === 'societyCustomers' && (
            <FlatList
              data={customers.filter((c) => c.society === selectedSociety)}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.card}
                  onPress={() => {
                    setSelectedCustomerForSchedule(item);
                    setSchedDate(getFormattedDate(0));
                    setAddStep('scheduleForm');
                  }}
                >
                  <View style={styles.cardHeaderRow}>
                    <View>
                      <Text style={styles.cardSociety}>
                        Flat {item.flat} • {item.name}
                      </Text>
                      <Text style={styles.cardPhone}>{item.phone}</Text>
                    </View>
                    <Ionicons name="calendar-outline" size={20} color="#0D9488" />
                  </View>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>No customers in {selectedSociety}</Text>
                  <Text style={styles.emptySub}>Tap the + icon at top-right to add one.</Text>
                </View>
              }
            />
          )}

          {addStep === 'scheduleForm' && selectedCustomerForSchedule && (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              <View style={styles.infoBanner}>
                <Text style={styles.cardSociety}>{selectedCustomerForSchedule.name}</Text>
                <Text style={styles.cardCustomer}>
                  {selectedCustomerForSchedule.society} • Flat {selectedCustomerForSchedule.flat}
                </Text>
                <Text style={styles.cardPhone}>{selectedCustomerForSchedule.phone}</Text>
              </View>

              <Text style={styles.label}>Select Date</Text>
              <View style={styles.quickDateRow}>
                {[
                  { label: 'Today', val: getFormattedDate(0) },
                  { label: 'Tomorrow', val: getFormattedDate(1) },
                  { label: 'Day After', val: getFormattedDate(2) },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.chip, schedDate === opt.val && styles.chipActive]}
                    onPress={() => setSchedDate(opt.val)}
                  >
                    <Text style={[styles.chipText, schedDate === opt.val && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.input}
                value={schedDate}
                onChangeText={setSchedDate}
                placeholder="YYYY-MM-DD"
              />

              <Text style={styles.label}>Select Time</Text>
              <View style={styles.timeInputRow}>
                <TextInput
                  style={[styles.input, styles.timeBox]}
                  value={schedHour}
                  onChangeText={setSchedHour}
                  keyboardType="numeric"
                  maxLength={2}
                  placeholder="HH"
                />
                <Text style={styles.timeColon}>:</Text>
                <TextInput
                  style={[styles.input, styles.timeBox]}
                  value={schedMinute}
                  onChangeText={setSchedMinute}
                  keyboardType="numeric"
                  maxLength={2}
                  placeholder="MM"
                />
                <TouchableOpacity
                  style={[styles.periodBtn, schedPeriod === 'AM' && styles.periodBtnActive]}
                  onPress={() => setSchedPeriod('AM')}
                >
                  <Text style={[styles.periodText, schedPeriod === 'AM' && styles.periodTextActive]}>
                    AM
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.periodBtn, schedPeriod === 'PM' && styles.periodBtnActive]}
                  onPress={() => setSchedPeriod('PM')}
                >
                  <Text style={[styles.periodText, schedPeriod === 'PM' && styles.periodTextActive]}>
                    PM
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Extra Note (Optional)</Text>
              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                placeholder="e.g. Call before coming, heavy newspapers..."
                placeholderTextColor="#94A3B8"
                multiline
                value={schedNote}
                onChangeText={setSchedNote}
              />

              <TouchableOpacity style={styles.primaryBtn} onPress={handleSchedulePickup}>
                <Text style={styles.primaryBtnText}>Save Schedule</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* MODAL 2: ADD NEW CUSTOMER */}
      <Modal visible={isNewCustomerModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalCardHeader}>
              <Text style={styles.modalCardTitle}>Add New Customer</Text>
              <TouchableOpacity onPress={() => setIsNewCustomerModalOpen(false)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Customer Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Rajesh Patel"
              value={newCustName}
              onChangeText={setNewCustName}
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 9876543210"
              keyboardType="phone-pad"
              value={newCustPhone}
              onChangeText={setNewCustPhone}
            />

            <Text style={styles.label}>Society Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Shantiniketan Residency"
              value={newCustSociety}
              onChangeText={setNewCustSociety}
            />

            <Text style={styles.label}>Flat / House Number</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. B-402"
              value={newCustFlat}
              onChangeText={setNewCustFlat}
            />

            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveNewCustomer}>
              <Text style={styles.primaryBtnText}>Save Customer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: COMPLETE PICKUP (PAYMENT & ITEMS) */}
      <Modal visible={!!completingPickup} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalCardHeader}>
              <Text style={styles.modalCardTitle}>Complete Pickup</Text>
              <TouchableOpacity onPress={() => setCompletingPickup(null)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            {completingPickup && (
              <Text style={styles.mutedText}>
                {completingPickup.customerName} • {completingPickup.society} ({completingPickup.flat})
              </Text>
            )}

            <Text style={[styles.label, { marginTop: 12 }]}>Amount Paid (₹)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 350"
              keyboardType="numeric"
              value={paidAmount}
              onChangeText={setPaidAmount}
            />

            <Text style={styles.label}>Items Collected / Notes</Text>
            <TextInput
              style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
              placeholder="e.g. 15kg newspaper, 4kg plastic, cardboard..."
              multiline
              value={collectedItems}
              onChangeText={setCollectedItems}
            />

            <TouchableOpacity style={styles.primaryBtn} onPress={handleCompletePickup}>
              <Text style={styles.primaryBtnText}>Mark as Completed</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL 4: CUSTOMER DETAILS & HISTORY */}
      <Modal visible={!!viewingCustomer} animationType="slide">
        <SafeAreaView style={styles.container}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setViewingCustomer(null)} style={styles.iconBtn}>
              <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle}>Customer Profile</Text>
            <View style={{ width: 32 }} />
          </View>

          {viewingCustomer && (
            <View style={styles.screenBody}>
              <View style={[styles.card, { margin: 16, marginBottom: 8 }]}>
                <Text style={styles.profileName}>{viewingCustomer.name}</Text>
                <Text style={styles.cardCustomer}>
                  {viewingCustomer.society} • Flat {viewingCustomer.flat}
                </Text>
                <TouchableOpacity
                  style={[styles.callBtn, { marginTop: 12, alignSelf: 'flex-start' }]}
                  onPress={() => handleCall(viewingCustomer.phone)}
                >
                  <Ionicons name="call-outline" size={16} color="#0F172A" />
                  <Text style={styles.callBtnText}>{viewingCustomer.phone}</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.sectionTitle, { marginHorizontal: 16 }]}>Pickup History</Text>
              <FlatList
                data={customerHistory}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: 16, paddingTop: 4 }}
                renderItem={({ item }) => (
                  <View style={styles.card}>
                    <View style={styles.cardHeaderRow}>
                      <Text style={styles.cardSociety}>
                        {item.date} • {item.time}
                      </Text>
                      <Text
                        style={[
                          styles.statusTag,
                          item.status === 'completed' ? styles.statusDone : styles.statusPending,
                        ]}
                      >
                        {item.status.toUpperCase()}
                      </Text>
                    </View>
                    {item.status === 'completed' ? (
                      <View style={styles.completedBox}>
                        <Text style={styles.completedAmount}>Paid: ₹{item.amountPaid || 0}</Text>
                        <Text style={styles.completedItems}>Items: {item.itemsCollected}</Text>
                      </View>
                    ) : (
                      !!item.note && <Text style={styles.cardNote}>Note: {item.note}</Text>
                    )}
                  </View>
                )}
                ListEmptyComponent={
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>No history yet</Text>
                    <Text style={styles.emptySub}>Scheduled and completed pickups will appear here.</Text>
                  </View>
                }
              />
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  headerSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  screenBody: {
    flex: 1,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    marginBottom: 8,
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E2E8F0',
  },
  segmentRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#0F172A',
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardSociety: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardCustomer: {
    fontSize: 14,
    color: '#475569',
    marginTop: 3,
  },
  cardPhone: {
    fontSize: 13,
    color: '#0D9488',
    fontWeight: '600',
    marginTop: 4,
  },
  cardDate: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
  },
  cardNote: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 8,
    fontStyle: 'italic',
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  timeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  callBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  completeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  completedBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#F0FDFA',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  completedAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
  },
  completedItems: {
    fontSize: 13,
    color: '#334155',
    marginTop: 2,
  },
  searchRow: {
    flexDirection: 'row',
    padding: 16,
    paddingBottom: 4,
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  topAddBtn: {
    width: 44,
    height: 44,
    backgroundColor: '#0F172A',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 68,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: 6,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  navLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '600',
  },
  navLabelActive: {
    color: '#0D9488',
  },
  centerFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0D9488',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -24,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  modalHeader: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  iconBtn: {
    padding: 4,
  },
  infoBanner: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0F172A',
    marginBottom: 14,
  },
  quickDateRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#0F172A',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  timeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  timeBox: {
    width: 60,
    textAlign: 'center',
    marginBottom: 0,
  },
  timeColon: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  periodBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  periodBtnActive: {
    backgroundColor: '#0D9488',
  },
  periodText: {
    fontWeight: '700',
    color: '#475569',
  },
  periodTextActive: {
    color: '#FFFFFF',
  },
  primaryBtn: {
    backgroundColor: '#0D9488',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
  },
  modalCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 12,
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  primarySmallBtn: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primarySmallBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  societyManageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  societyManageText: {
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '500',
  },
  settingActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  settingActionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  settingActionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusTag: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  statusDone: {
    backgroundColor: '#CCFBF1',
    color: '#0F766E',
  },
  statusPending: {
    backgroundColor: '#FEF3C7',
    color: '#B45309',
  },
  emptyBox: {
    alignItems: 'center',
    marginTop: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#475569',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
  },
  mutedText: {
    fontSize: 13,
    color: '#64748B',
  },
  versionText: {
    textAlign: 'center',
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 20,
  },
});
