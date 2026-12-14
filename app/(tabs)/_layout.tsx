import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../lib/haptics';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(active: IconName, inactive: IconName) {
	return ({ color, focused }: { color: string; focused: boolean }) => (
		<Ionicons name={focused ? active : inactive} size={24} color={color} />
	);
}

export default function TabsLayout() {
	const { t } = useTranslation();
	const insets = useSafeAreaInsets();

	return (
		<Tabs
			screenListeners={{
				tabPress: () => haptic('selection'),
			}}
			screenOptions={{
				headerShown: false,
				tabBarStyle: {
					backgroundColor: 'rgba(14,14,21,0.96)',
					borderTopColor: 'rgba(255,255,255,0.06)',
					height: 62 + insets.bottom,
					paddingBottom: Math.max(insets.bottom, 6),
					...(Platform.OS === 'web'
						? ({ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' } as object)
						: null),
				},
				tabBarLabelStyle: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
				tabBarActiveTintColor: '#a48bff',
				tabBarInactiveTintColor: '#6f6f88',
				sceneStyle: { backgroundColor: '#0b0b12' },
				animation: 'shift',
			}}
		>
			<Tabs.Screen
				name='index'
				options={{
					title: t('tabs.home'),
					tabBarIcon: tabIcon('home', 'home-outline'),
				}}
			/>
			<Tabs.Screen
				name='upcoming'
				options={{
					title: t('tabs.upcoming'),
					tabBarIcon: tabIcon('calendar', 'calendar-outline'),
				}}
			/>
			<Tabs.Screen
				name='search'
				options={{
					title: t('tabs.search'),
					tabBarIcon: tabIcon('search', 'search-outline'),
				}}
			/>
			<Tabs.Screen
				name='library'
				options={{
					title: t('tabs.library'),
					tabBarIcon: tabIcon('albums', 'albums-outline'),
				}}
			/>

			<Tabs.Screen
				name='profile'
				options={{
					title: t('tabs.you'),
					tabBarIcon: tabIcon('person-circle', 'person-circle-outline'),
				}}
			/>
			<Tabs.Screen
				name='settings'
				options={{
					href: null,
				}}
			/>
		</Tabs>
	);
}
