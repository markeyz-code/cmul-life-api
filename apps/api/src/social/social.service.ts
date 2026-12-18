import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { levelForXp, type ChatMessage, type FriendRecord, type PlayerProfile, type ReportRecord, type StudyGroup } from '@cmul/shared';
import { StoreService } from '../store/store.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { GamificationService } from '../gamification/gamification.service';
import { PresenceService } from '../realtime/presence.service';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class SocialService {
  constructor(
    private readonly store: StoreService,
    private readonly analytics: AnalyticsService,
    private readonly gamification: GamificationService,
    private readonly presence: PresenceService,
    private readonly cache: CacheService,
  ) {}

  private async profile(userId: string): Promise<PlayerProfile> {
    const record = await this.store.findOne('profiles', { userId });
    if (!record) throw new NotFoundException('Profile not found.');
    return record as unknown as PlayerProfile;
  }

  async players(userId: string, query = '') {
    const profiles = (await this.store.list('profiles')) as unknown as PlayerProfile[];
    const online = this.presence.onlineUserIds();
    const q = query.trim().toLowerCase();
    return profiles
      .filter((profile) => profile.userId !== userId)
      .filter((profile) => !profile.blockedUserIds?.includes(userId))
      .filter((profile) => !q || profile.displayName.toLowerCase().includes(q) || profile.mode.includes(q))
      .slice(0, 40)
      .map((profile) => ({
        userId: profile.userId,
        displayName: profile.displayName,
        mode: profile.mode,
        level: levelForXp(profile.xp),
        avatar: profile.avatar,
        online: online.has(profile.userId),
        isSeed: profile.isSeed,
      }));
  }

  async mentors(userId: string) {
    const me = await this.profile(userId);
    const profiles = (await this.store.list('profiles', { mode: 'student' })) as unknown as PlayerProfile[];
    const myLevel = levelForXp(me.xp);
    const online = this.presence.onlineUserIds();
    return profiles
      .filter((profile) => profile.userId !== userId && levelForXp(profile.xp) >= Math.max(2, myLevel + 1))
      .slice(0, 12)
      .map((profile) => ({
        userId: profile.userId,
        displayName: profile.displayName,
        level: levelForXp(profile.xp),
        avatar: profile.avatar,
        online: online.has(profile.userId),
        studentLevel: profile.student?.level ?? 600,
      }));
  }

  async friends(userId: string) {
    const all = (await this.store.list('friendships')) as unknown as FriendRecord[];
    const mine = all.filter((record) => record.requesterId === userId || record.addresseeId === userId);
    const online = this.presence.onlineUserIds();
    return mine
      .map((record) => {
        const otherId = record.requesterId === userId ? record.addresseeId : record.requesterId;
        const otherName = record.requesterId === userId ? record.addresseeName : record.requesterName;
        return { ...record, otherId, otherName, online: online.has(otherId) };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async sendFriendRequest(userId: string, targetUserId: string, kind: 'friend' | 'mentor' = 'friend') {
    if (userId === targetUserId) throw new BadRequestException('You cannot add yourself.');
    const target = await this.store.findOne('profiles', { userId: targetUserId });
    if (!target) throw new NotFoundException('Player not found.');
    const me = await this.profile(userId);
    if (me.blockedUserIds.includes(targetUserId)) throw new BadRequestException('You have blocked this player.');
    const existing = await this.store.findOne('friendships', { requesterId: userId, addresseeId: targetUserId });
    const reverse = await this.store.findOne('friendships', { requesterId: targetUserId, addresseeId: userId });
    if (existing || reverse) throw new BadRequestException('A request or connection already exists.');
    const record: FriendRecord = {
      id: crypto.randomUUID(),
      requesterId: userId,
      addresseeId: targetUserId,
      requesterName: me.displayName,
      addresseeName: (target as unknown as PlayerProfile).displayName,
      status: kind === 'mentor' ? 'mentor-pending' : 'pending',
      createdAt: new Date().toISOString(),
    };
    await this.store.insert('friendships', record);
    await this.analytics.track('friend_request', userId, { meta: { targetUserId, kind } });
    return record;
  }

  async respondFriend(userId: string, id: string, accept: boolean) {
    const record = await this.store.get('friendships', id);
    if (!record) throw new NotFoundException('Request not found.');
    const friend = record as unknown as FriendRecord;
    if (friend.addresseeId !== userId) throw new ForbiddenException('This request is not yours to answer.');
    if (friend.status === 'accepted' || friend.status === 'mentor') throw new BadRequestException('Already connected.');
    if (!accept) {
      await this.store.delete('friendships', id);
      return { accepted: false };
    }
    const status = friend.status === 'mentor-pending' ? 'mentor' : 'accepted';
    await this.store.update('friendships', id, { status });
    if (status === 'mentor') {
      for (const participant of [friend.requesterId, friend.addresseeId]) {
        const profileRecord = await this.store.findOne('profiles', { userId: participant });
        if (!profileRecord) continue;
        const profile = profileRecord as unknown as PlayerProfile;
        this.gamification.addXp(profile, 20);
        const badge =
          participant === friend.addresseeId
            ? this.gamification.evaluateBadges(profile)
            : this.gamification.evaluateBadges(profile);
        profile.updatedAt = new Date().toISOString();
        await this.store.update('profiles', profile.id, profile);
        void badge;
      }
    }
    return { accepted: true, status };
  }

  async removeFriend(userId: string, id: string) {
    const record = await this.store.get('friendships', id);
    if (!record) throw new NotFoundException('Connection not found.');
    const friend = record as unknown as FriendRecord;
    if (friend.requesterId !== userId && friend.addresseeId !== userId) {
      throw new ForbiddenException('Not your connection.');
    }
    await this.store.delete('friendships', id);
    return { removed: true };
  }

  async block(userId: string, targetUserId: string, block = true) {
    if (targetUserId === userId) throw new BadRequestException('You cannot block yourself.');
    const me = await this.profile(userId);
    me.blockedUserIds = block
      ? Array.from(new Set([...me.blockedUserIds, targetUserId]))
      : me.blockedUserIds.filter((id) => id !== targetUserId);
    me.updatedAt = new Date().toISOString();
    await this.store.update('profiles', me.id, me);
    if (block) {
      const all = (await this.store.list('friendships')) as unknown as FriendRecord[];
      for (const record of all) {
        if (
          (record.requesterId === userId && record.addresseeId === targetUserId) ||
          (record.requesterId === targetUserId && record.addresseeId === userId)
        ) {
          await this.store.delete('friendships', record.id);
        }
      }
    }
    return { blocked: block, blockedUserIds: me.blockedUserIds };
  }

  async report(userId: string, messageId: string, reason: string) {
    const limit = await this.cache.rateLimit(`report:${userId}`, 8, 3600);
    if (!limit.allowed) throw new BadRequestException('Too many reports. Contact a moderator if this is urgent.');
    const message = await this.store.get('chat_messages', messageId);
    if (!message) throw new NotFoundException('Message not found.');
    const chat = message as unknown as ChatMessage;
    if (chat.userId === userId) throw new BadRequestException('You cannot report your own message.');
    const me = await this.profile(userId);
    const report: ReportRecord = {
      id: crypto.randomUUID(),
      reporterId: userId,
      reporterName: me.displayName,
      reportedUserId: chat.userId,
      reportedName: chat.displayName,
      messageId,
      messageText: chat.text,
      reason: reason.trim().slice(0, 300),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    await this.store.insert('reports', report);
    await this.analytics.track('chat_reported', userId, { meta: { reportedUserId: chat.userId } });
    return { reported: true, reportId: report.id };
  }

  async groups() {
    const groups = (await this.store.list('study_groups')) as unknown as StudyGroup[];
    return groups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createGroup(userId: string, input: { name: string; description: string; courseCode: string; meetingZoneId: string }) {
    const me = await this.profile(userId);
    if (!input.name.trim()) throw new BadRequestException('Group name is required.');
    const map = await this.store.get('maps', 'main');
    const mapData = map as unknown as { locations: { id: string; name: string }[] } | null;
    const zone = mapData?.locations.find((location) => location.id === input.meetingZoneId);
    if (!zone) throw new BadRequestException('Choose a valid meeting location from the map.');
    const group: StudyGroup = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      description: input.description.trim().slice(0, 300),
      courseCode: input.courseCode.trim().toUpperCase().slice(0, 12),
      meetingZoneId: input.meetingZoneId,
      ownerId: userId,
      ownerName: me.displayName,
      memberIds: [userId],
      createdAt: new Date().toISOString(),
    };
    await this.store.insert('study_groups', group);
    await this.analytics.track('study_group_created', userId, { meta: { groupId: group.id } });
    return group;
  }

  async joinGroup(userId: string, groupId: string) {
    const record = await this.store.get('study_groups', groupId);
    if (!record) throw new NotFoundException('Study group not found.');
    const group = record as unknown as StudyGroup;
    if (!group.memberIds.includes(userId)) group.memberIds.push(userId);
    await this.store.update('study_groups', group.id, group);
    return group;
  }

  async leaveGroup(userId: string, groupId: string) {
    const record = await this.store.get('study_groups', groupId);
    if (!record) throw new NotFoundException('Study group not found.');
    const group = record as unknown as StudyGroup;
    if (group.ownerId === userId) {
      await this.store.delete('study_groups', group.id);
      return { left: true, deleted: true };
    }
    group.memberIds = group.memberIds.filter((id) => id !== userId);
    await this.store.update('study_groups', group.id, group);
    return { left: true, deleted: false };
  }
}
